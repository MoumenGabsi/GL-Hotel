import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { UsersService, type SafeUser } from '../users/users.service.js';

export interface AuthTokens {
  accessToken: string;
  expiresInSeconds: number;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly jwtSecret: string;
  private readonly jwtExpiresIn: string;
  private readonly resetTtlMinutes: number;
  private readonly appUrl: string;

  constructor(
    private readonly users: UsersService,
    private readonly prisma: PrismaService,
  ) {
    const secret = process.env['JWT_SECRET'];
    if (!secret) {
      throw new Error('JWT_SECRET is not set');
    }
    this.jwtSecret = secret;
    this.jwtExpiresIn = process.env['JWT_EXPIRES_IN'] ?? '1h';
    this.resetTtlMinutes = Number(process.env['RESET_TOKEN_TTL_MINUTES'] ?? '30');
    this.appUrl = process.env['APP_URL'] ?? process.env['FRONTEND_URL'] ?? 'http://localhost:4200';
  }

  async register(input: {
    nom: string;
    email: string;
    telephone: string;
    motDePasse: string;
  }): Promise<{ user: SafeUser; tokens: AuthTokens }> {
    const email = input.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(input.motDePasse, 10);
    try {
      const user = await this.users.create({
        nom: input.nom.trim(),
        email,
        telephone: input.telephone.trim(),
        passwordHash,
      });
      const tokens = this.issueTokens(user.id, user.email, user.role);
      return { user: this.users.toSafeUser(user), tokens };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Un compte existe deja avec cet e-mail.');
      }
      throw err;
    }
  }

  async login(input: { email: string; motDePasse: string }): Promise<{ user: SafeUser; tokens: AuthTokens }> {
    const generic = new UnauthorizedException('Identifiants invalides.');
    const email = input.email.trim().toLowerCase();
    const user = await this.users.findByEmail(email);
    if (!user) {
      // Mitigate timing-based user enumeration.
      await bcrypt.hash(input.motDePasse, 10);
      throw generic;
    }
    const ok = await bcrypt.compare(input.motDePasse, user.passwordHash);
    if (!ok) {
      throw generic;
    }
    const tokens = this.issueTokens(user.id, user.email, user.role);
    return { user: this.users.toSafeUser(user), tokens };
  }

  async me(userId: string): Promise<SafeUser> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new UnauthorizedException('Session invalide.');
    }
    return this.users.toSafeUser(user);
  }

  async forgotPassword(emailRaw: string): Promise<{ message: string }> {
    const email = emailRaw.trim().toLowerCase();
    const user = await this.users.findByEmail(email);
    // Always return the same message to avoid account enumeration.
    const message = 'Si un compte existe pour cet e-mail, un lien de reinitialisation a ete genere.';

    if (!user) {
      return { message };
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + this.resetTtlMinutes * 60 * 1000);

    // Invalidate previous unused tokens for this user.
    await this.prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    await this.prisma.passwordResetToken.create({
      data: { tokenHash, userId: user.id, expiresAt },
    });

    const link = `${this.appUrl.replace(/\/$/, '')}/reset-password?token=${rawToken}`;
    if ((process.env['NODE_ENV'] ?? 'development') !== 'production') {
      this.logger.warn(`[DEV] Lien de reinitialisation mot de passe pour ${email}: ${link}`);
    } else {
      // In production, an email provider would be called here. No secret/token logged.
      this.logger.log(`Lien de reinitialisation genere pour l'utilisateur ${user.id} (expire dans ${this.resetTtlMinutes} min).`);
    }

    return { message };
  }

  async resetPassword(token: string, nouveauMotDePasse: string): Promise<{ message: string }> {
    const tokenHash = this.hashToken(token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('Lien de reinitialisation invalide ou expire.');
    }

    const passwordHash = await bcrypt.hash(nouveauMotDePasse, 10);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
    ]);

    return { message: 'Mot de passe reinitialise avec succes.' };
  }

  verifyAccessToken(token: string): { sub: string; email: string; role: string } {
    try {
      const payload = jwt.verify(token, this.jwtSecret) as {
        sub: string;
        email: string;
        role: string;
      };
      return payload;
    } catch {
      throw new UnauthorizedException('Session invalide ou expiree.');
    }
  }

  issueTokens(userId: string, email: string, role: string): AuthTokens {
    const expiresInSeconds = this.parseExpiresInSeconds(this.jwtExpiresIn);
    const accessToken = jwt.sign({ sub: userId, email, role }, this.jwtSecret, {
      expiresIn: expiresInSeconds,
    });
    return { accessToken, expiresInSeconds };
  }

  getCookieName(): string {
    return 'access_token';
  }

  getCookieOptions(maxAgeSeconds: number) {
    const isProd = (process.env['NODE_ENV'] ?? 'development') === 'production';
    return {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: isProd,
      path: '/',
      maxAge: maxAgeSeconds * 1000,
    };
  }

  getClearCookieOptions() {
    const isProd = (process.env['NODE_ENV'] ?? 'development') === 'production';
    return {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: isProd,
      path: '/',
    };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private parseExpiresInSeconds(value: string): number {
    const m = /^(\d+)([smhd])?$/.exec(value.trim());
    if (!m) {
      const n = Number(value);
      return Number.isFinite(n) && n > 0 ? n : 3600;
    }
    const n = Number(m[1]);
    const unit = m[2] ?? 's';
    switch (unit) {
      case 'd':
        return n * 86400;
      case 'h':
        return n * 3600;
      case 'm':
        return n * 60;
      default:
        return n;
    }
  }
}
