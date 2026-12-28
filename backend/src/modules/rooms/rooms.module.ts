import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PhotoStorage } from './photo-storage.service.js';
import { RoomsController } from './rooms.controller.js';
import { RoomsService } from './rooms.service.js';

@Module({
  imports: [AuthModule],
  controllers: [RoomsController],
  providers: [RoomsService, PhotoStorage],
})
export class RoomsModule {}
