import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { UsersModule } from '../users/users.module.js';
import { RolesController } from './roles.controller.js';

@Module({
  imports: [AuthModule, UsersModule],
  controllers: [RolesController],
})
export class RolesModule {}
