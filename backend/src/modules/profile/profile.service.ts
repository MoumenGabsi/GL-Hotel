import { BadRequestException, Injectable } from '@nestjs/common';
import { hashPassword, verifyPassword } from '../../common/password.js';
import { AuthService } from '../auth/auth.service.js';
import { type SafeUser, UsersService } from '../users/users.service.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';

@Injectable()
export class ProfileService {
  constructor(
    private readonly users: UsersService,
    private readonly auth: AuthService,
  ) {}

  async update(userId: number, dto: UpdateProfileDto): Promise<SafeUser> {
    const user = await this.users.update(userId, {
      name: dto.nom,
      email: dto.email,
      phone: dto.telephone,
    });
    return this.users.toSafeUser(user);
  }

  async changePassword(
    userId: number,
    dto: ChangePasswordDto,
    currentToken: string | undefined,
  ): Promise<{ message: string }> {
    const user = await this.users.findByIdWithPassword(userId);
    // Same answer for a missing hash and a wrong password: no hint about the account.
    if (
      !user?.passwordHash ||
      !(await verifyPassword(dto.ancienMotDePasse, user.passwordHash))
    ) {
      throw new BadRequestException('Incorrect current password.');
    }
    await this.users.updatePassword(
      userId,
      await hashPassword(dto.nouveauMotDePasse),
    );
    // Whoever knew the old password is logged out everywhere except here.
    await this.auth.revokeOtherSessions(userId, currentToken);
    return { message: 'Your password has been changed.' };
  }
}
