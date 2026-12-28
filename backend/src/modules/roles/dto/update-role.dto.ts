import { IsEnum } from 'class-validator';
import { UserRole } from '../../../database/entities/index.js';

export class UpdateRoleDto {
  @IsEnum(UserRole, {
    message: 'Role must be client, receptionist or admin.',
  })
  role!: UserRole;
}
