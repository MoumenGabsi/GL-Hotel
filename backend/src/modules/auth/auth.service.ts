import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import {
  DataSource,
  In,
  IsNull,
  LessThan,
  MoreThan,
  Not,
  Repository,
} from 'typeorm';
import { hashPassword, verifyPassword } from '../../common/password.js';
import {
  PasswordToken,
  PasswordTokenPurpose,
  Session,
  User,
} from '../../database/entities/index.js';
import { type SafeUser, UsersService } from '../users/users.service.js';

export const SESSION_COOKIE = 'session';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export interface NewSession {
  token: string;
  expiresAt: Date;
  /** Keep the cookie after the browser closes. */
  persistent: boolean;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersService,
    private readonly config: ConfigService,
    @InjectRepository(Session) private readonly sessions: Repository<Session>,
    @InjectRepository(PasswordToken)
    private readonly passwordTokens: Repository<PasswordToken>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async register(input: {
    nom: string;
    email: string;
    telephone: string;
    motDePasse: string;
  }): Promise<{ user: SafeUser; session: NewSession }> {
    const user = await this.users.create({
      name: input.nom,
      email: input.email,
      phone: input.telephone,
      passwordHash: await hashPassword(input.motDePasse),
    });
    return {
      user: this.users.toSafeUser(user),
      session: await this.openSession(user.id, false),
    };
  }

  async login(input: {
    email: string;
    motDePasse: string;
    seSouvenir?: boolean;
  }): Promise<{ user: SafeUser; session: NewSession }> {
    const user = await this.users.findForLogin(input.email);
    // Same work and same answer whatever is wrong, so nobody can find out
    // which e-mails have an account.
    const matches = user?.passwordHash
      ? await verifyPassword(input.motDePasse, user.passwordHash)
      : await hashPassword(input.motDePasse).then(() => false);
    if (!user?.isActive || !matches) {
      throw new UnauthorizedException('Incorrect email or password.');
    }
    await this.sessions.delete({
      userId: user.id,
      expiresAt: LessThan(new Date()),
    });
    return {
      user: this.users.toSafeUser(user),
      session: await this.openSession(user.id, input.seSouvenir ?? false),
    };
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.sessions.update(
      { tokenHash: hashToken(token), revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  /** Ends every other session of the account, keeping the current one. */
  async revokeOtherSessions(
    userId: number,
    currentToken: string | undefined,
  ): Promise<void> {
    const currentHash = currentToken ? hashToken(currentToken) : undefined;
    await this.sessions.update(
      {
        userId,
        revokedAt: IsNull(),
        ...(currentHash && { tokenHash: Not(currentHash) }),
      },
      { revokedAt: new Date() },
    );
  }

  /** The user behind a session cookie, or null if it has ended. */
  async findSessionUser(token: string | undefined): Promise<User | null> {
    if (!token) return null;
    const session = await this.sessions.findOne({
      where: {
        tokenHash: hashToken(token),
        revokedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
        user: { isActive: true },
      },
      relations: { user: true },
    });
    return session?.user ?? null;
  }

  async forgotPassword(email: string): Promise<{ message: string }> {
    // Always the same message, so nobody can find out which e-mails have an account.
    const message =
      'If an account exists for this email, a reset link has been created.';
    const user = await this.users.findActiveByEmail(email);
    if (!user) return { message };

    await this.issueLink(user, PasswordTokenPurpose.Reset);
    return { message };
  }

  /** First password of a receptionist account created by an administrator. */
  async inviteStaff(user: { id: number; email: string }): Promise<void> {
    await this.issueLink(user, PasswordTokenPurpose.Invite);
  }

  /** A link works once, expires, and never has its token stored in clear. */
  async resetPassword(
    token: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    const passwordHash = await hashPassword(newPassword);
    const tokenHash = hashToken(token);
    const purposes = [PasswordTokenPurpose.Reset, PasswordTokenPurpose.Invite];
    let invited = false;
    await this.dataSource.transaction(async (db) => {
      // One statement marks the link as used: two simultaneous requests cannot both pass.
      const used = await db.update(
        PasswordToken,
        {
          tokenHash,
          purpose: In(purposes),
          usedAt: IsNull(),
          expiresAt: MoreThan(new Date()),
        },
        { usedAt: new Date() },
      );
      if (!used.affected) {
        throw new BadRequestException('Invalid or expired reset link.');
      }
      const link = await db.findOneByOrFail(PasswordToken, { tokenHash });
      const user = await db.findOneBy(User, {
        id: link.userId,
        isActive: true,
      });
      if (!user) {
        throw new BadRequestException('Invalid or expired reset link.');
      }
      invited = link.purpose === PasswordTokenPurpose.Invite;
      await db.update(User, { id: link.userId }, { passwordHash });
      // A new link replaces any other link still unused for this account.
      await db.update(
        PasswordToken,
        { userId: link.userId, usedAt: IsNull(), id: Not(link.id) },
        { usedAt: new Date() },
      );
      // Whoever knew the old password is logged out everywhere.
      await db.update(
        Session,
        { userId: link.userId, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
    });
    return {
      message: invited
        ? 'Your password has been set.'
        : 'Your password has been reset.',
    };
  }

  private async issueLink(
    user: { id: number; email: string },
    purpose: PasswordTokenPurpose,
  ): Promise<void> {
    const token = newToken();
    const minutes = this.setting('RESET_TOKEN_TTL_MINUTES', 30);
    // A new link replaces the previous ones of the same kind.
    await this.passwordTokens.update(
      { userId: user.id, purpose, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    await this.passwordTokens.insert({
      userId: user.id,
      purpose,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + minutes * MINUTE),
    });

    const label =
      purpose === PasswordTokenPurpose.Invite
        ? 'Staff invitation'
        : 'Password reset';
    if (this.config.get('NODE_ENV') === 'production') {
      // To do: send the link by e-mail. It must never reach production logs.
      this.logger.error(`${label} link not sent: no e-mail service is set up.`);
    } else {
      const site = this.config.get<string>(
        'FRONTEND_URL',
        'http://localhost:4200',
      );
      this.logger.warn(
        `[DEV] ${label} link for ${user.email}: ${site}/reset-password?token=${token}`,
      );
    }
  }

  private async openSession(
    userId: number,
    persistent: boolean,
  ): Promise<NewSession> {
    const token = newToken();
    const duration = persistent
      ? this.setting('SESSION_REMEMBER_DAYS', 30) * DAY
      : this.setting('SESSION_TTL_MINUTES', 60) * MINUTE;
    const expiresAt = new Date(Date.now() + duration);
    await this.sessions.insert({
      userId,
      tokenHash: hashToken(token),
      expiresAt,
    });
    return { token, expiresAt, persistent };
  }

  private setting(name: string, fallback: number): number {
    const value = Number(this.config.get<string>(name) ?? fallback);
    if (!(value > 0)) throw new Error(`${name} must be a positive number`);
    return value;
  }
}

const newToken = (): string => randomBytes(32).toString('base64url');

/** Only hashes are stored: a leaked database gives no usable session or link. */
const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');
