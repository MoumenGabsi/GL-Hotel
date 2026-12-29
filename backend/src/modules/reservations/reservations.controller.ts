import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { ReservationSource, UserRole } from '../../database/entities/index.js';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { RequireRole } from '../auth/roles.guard.js';
import { MailService } from '../mail/mail.service.js';
import { ConfirmStayDto, StayDto } from './dto/reservation.dto.js';
import { confirmationMail } from './reservation-mails.js';
import { ReservationsService } from './reservations.service.js';

/** A client's own reservations. Only the session says whose they are. */
@Controller('reservations')
@RequireRole(UserRole.Client)
export class ReservationsController {
  constructor(
    private readonly reservations: ReservationsService,
    private readonly mail: MailService,
  ) {}

  @Get('quote')
  async quote(@Query() stay: StayDto) {
    return { quote: await this.reservations.quote(stay) };
  }

  @Post()
  async book(
    @Req() { user }: AuthenticatedRequest,
    @Body() dto: ConfirmStayDto,
  ) {
    const reservation = await this.reservations.book({
      ...dto,
      customer: { userId: user.id },
      source: ReservationSource.Online,
    });
    // Once the booking is saved, never before.
    this.mail.send(confirmationMail(user, reservation));
    return { reservation };
  }

  @Get(':id')
  async findOne(
    @Req() { user }: AuthenticatedRequest,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return { reservation: await this.reservations.findOne(user.id, id) };
  }
}
