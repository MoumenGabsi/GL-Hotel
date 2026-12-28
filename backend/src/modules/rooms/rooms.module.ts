import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PricingModule } from '../pricing/pricing.module.js';
import { PhotoStorage } from './photo-storage.service.js';
import { RoomStatusController } from './room-status.controller.js';
import { RoomStatusService } from './room-status.service.js';
import { RoomsController } from './rooms.controller.js';
import { RoomsService } from './rooms.service.js';

@Module({
  imports: [AuthModule, PricingModule],
  controllers: [RoomsController, RoomStatusController],
  providers: [RoomsService, RoomStatusService, PhotoStorage],
  exports: [RoomStatusService],
})
export class RoomsModule {}
