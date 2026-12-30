import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AvailabilityModule } from '../availability/availability.module.js';
import { MailModule } from '../mail/mail.module.js';
import { PricingModule } from '../pricing/pricing.module.js';
import { UsersModule } from '../users/users.module.js';
import { CheckInQrService } from './check-in-qr.service.js';
import { ReceptionReservationsController } from './reception-reservations.controller.js';
import { ReceptionService } from './reception.service.js';
import { ReservationsController } from './reservations.controller.js';
import { ReservationsService } from './reservations.service.js';

@Module({
  imports: [
    AuthModule,
    AvailabilityModule,
    MailModule,
    PricingModule,
    UsersModule,
  ],
  controllers: [ReservationsController, ReceptionReservationsController],
  providers: [CheckInQrService, ReceptionService, ReservationsService],
  exports: [ReceptionService, ReservationsService],
})
export class ReservationsModule {}
