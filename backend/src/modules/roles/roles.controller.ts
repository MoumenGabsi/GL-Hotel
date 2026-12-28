import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Req,
} from '@nestjs/common';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { UserRole } from '../../database/entities/index.js';
import { type AuthenticatedRequest } from '../auth/auth.guard.js';
import { RequireRole } from '../auth/roles.guard.js';
import { UsersService } from '../users/users.service.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';

/** Only an administrator can read the accounts or grant and change roles. */
@Controller('users')
@RequireRole(UserRole.Admin)
export class RolesController {
  constructor(private readonly users: UsersService) {}

  @Get()
  async findAll() {
    const list = await this.users.findAll();
    return { users: list.map((user) => this.users.toSafeUser(user)) };
  }

  @HttpCode(HttpStatus.OK)
  @Patch(':id/role')
  async updateRole(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UpdateRoleDto,
    @Req() req: AuthenticatedRequest,
  ) {
    // An administrator cannot lock the hotel out by removing their own role.
    if (id === req.user.id) {
      throw new BadRequestException('You cannot change your own role.');
    }
    const user = await this.users.updateRole(id, dto.role);
    return { user: this.users.toSafeUser(user), message: 'Role updated.' };
  }
}
