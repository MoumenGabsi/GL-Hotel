import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { UserRole } from '../../database/entities/index.js';
import { RequireRole } from '../auth/roles.guard.js';
import { ReceptionService } from '../reservations/reception.service.js';
import { FrontDeskService } from './front-desk.service.js';

@Controller('reception')
@RequireRole(UserRole.Receptionist, UserRole.Admin)
export class FrontDeskController {
  constructor(
    private readonly frontDesk: FrontDeskService,
    private readonly reception: ReceptionService,
  ) {}

  @Get('today')
  today() {
    return this.frontDesk.today();
  }

  @Get('scan/:token')
  async scan(@Param('token') token: string) {
    return { reservationId: await this.frontDesk.findByToken(token) };
  }

  @HttpCode(HttpStatus.OK)
  @Post('reservations/:id/check-in')
  async checkIn(@Param('id', ParseIdPipe) id: number) {
    await this.frontDesk.checkIn(id);
    return { reservation: await this.reception.findOne(id) };
  }

  @HttpCode(HttpStatus.OK)
  @Post('reservations/:id/check-out')
  async checkOut(@Param('id', ParseIdPipe) id: number) {
    await this.frontDesk.checkOut(id);
    return { reservation: await this.reception.findOne(id) };
  }
}
