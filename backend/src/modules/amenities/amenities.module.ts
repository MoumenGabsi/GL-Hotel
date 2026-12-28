import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AmenitiesController } from './amenities.controller.js';
import { AmenitiesService } from './amenities.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AmenitiesController],
  providers: [AmenitiesService],
})
export class AmenitiesModule {}
