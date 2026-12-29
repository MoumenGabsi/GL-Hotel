import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PasswordToken, Session } from '../../database/entities/index.js';
import { AuthModule } from '../auth/auth.module.js';
import { UsersModule } from '../users/users.module.js';
import { StaffController } from './staff.controller.js';
import { StaffService } from './staff.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Session, PasswordToken]),
    AuthModule,
    UsersModule,
  ],
  controllers: [StaffController],
  providers: [StaffService],
})
export class StaffModule {}
