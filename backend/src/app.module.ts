import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { databaseOptions } from './config/database.config.js';
import { AmenitiesModule } from './modules/amenities/amenities.module.js';
import { AvailabilityModule } from './modules/availability/availability.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BillingModule } from './modules/billing/billing.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { FrontDeskModule } from './modules/front-desk/front-desk.module.js';
import { PricingModule } from './modules/pricing/pricing.module.js';
import { ProfileModule } from './modules/profile/profile.module.js';
import { PromotionsModule } from './modules/promotions/promotions.module.js';
import { ReservationsModule } from './modules/reservations/reservations.module.js';
import { RolesModule } from './modules/roles/roles.module.js';
import { RoomsModule } from './modules/rooms/rooms.module.js';
import { StaffModule } from './modules/staff/staff.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // First: it loads .env, which the modules below read.
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({ useFactory: () => databaseOptions() }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'backend',
    }),
    AmenitiesModule,
    AuthModule,
    AvailabilityModule,
    BillingModule,
    DashboardModule,
    FrontDeskModule,
    PricingModule,
    ProfileModule,
    PromotionsModule,
    ReservationsModule,
    RolesModule,
    RoomsModule,
    StaffModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
