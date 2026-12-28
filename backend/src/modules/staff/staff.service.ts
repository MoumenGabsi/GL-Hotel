import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import {
  PasswordToken,
  Session,
  UserRole,
} from '../../database/entities/index.js';
import { AuthService } from '../auth/auth.service.js';
import { UsersService } from '../users/users.service.js';
import { CreateStaffDto } from './dto/create-staff.dto.js';

@Injectable()
export class StaffService {
  constructor(
    private readonly users: UsersService,
    private readonly auth: AuthService,
    @InjectRepository(Session) private readonly sessions: Repository<Session>,
    @InjectRepository(PasswordToken)
    private readonly passwordTokens: Repository<PasswordToken>,
  ) {}

  async create(dto: CreateStaffDto) {
    // No password is chosen here: the account is completed through an expiring link.
    const user = await this.users.create({
      name: dto.nom,
      email: dto.email,
      phone: null,
      passwordHash: null,
      role: UserRole.Receptionist,
      isActive: true,
    });
    await this.auth.inviteStaff(user);
    return {
      user: this.users.toSafeUser(user),
      message:
        'Receptionist account created. An invitation link has been created.',
    };
  }

  async list() {
    const list = await this.users.findByRole([
      UserRole.Receptionist,
      UserRole.Admin,
    ]);
    return { users: list.map((user) => this.users.toSafeUser(user)) };
  }

  /** Disabling never deletes the account or its history. */
  async setStatus(id: number, isActive: boolean, currentUserId: number) {
    if (id === currentUserId) {
      throw new BadRequestException('You cannot change your own status.');
    }
    const existing = await this.users.findById(id);
    if (!existing || existing.role === UserRole.Client) {
      throw new NotFoundException('Staff account not found.');
    }
    if (existing.role !== UserRole.Receptionist) {
      throw new BadRequestException(
        'Only receptionist accounts can be enabled or disabled.',
      );
    }

    const user = await this.users.setActive(id, isActive);
    let message = isActive
      ? 'Staff account reactivated.'
      : 'Staff account disabled.';
    if (!isActive) {
      // Sessions end at once, and pending invitation links can no longer be used.
      await this.sessions.update(
        { userId: id, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
      await this.passwordTokens.update(
        { userId: id, usedAt: IsNull() },
        { usedAt: new Date() },
      );
    } else if (!user.passwordHash) {
      await this.auth.inviteStaff(user);
      message += ' A new invitation link has been created.';
    }
    return { user: this.users.toSafeUser(user), message };
  }
}
