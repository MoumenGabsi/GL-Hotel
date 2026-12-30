import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  StreamableFile,
} from '@nestjs/common';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { ReservationSource, UserRole } from '../../database/entities/index.js';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { RequireRole } from '../auth/roles.guard.js';
import { SearchDto } from '../availability/dto/search.dto.js';
import { MailService } from '../mail/mail.service.js';
import { CheckInQrService } from './check-in-qr.service.js';
import { ConfirmStayDto, StayDto } from './dto/reservation.dto.js';
import { cancellationMail } from './reservation-mails.js';
import { ReservationsService } from './reservations.service.js';

/** A client's own reservations. Only the session says whose they are. */
@Controller('reservations')
@RequireRole(UserRole.Client)
export class ReservationsController {
  constructor(
    private readonly reservations: ReservationsService,
    private readonly mail: MailService,
    private readonly qr: CheckInQrService,
  ) {}

  @Get()
  findHistory(@Req() { user }: AuthenticatedRequest) {
    return this.reservations.findHistory(user.id);
  }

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
    await this.qr.sendConfirmation(user, reservation);
    return { reservation };
  }

  @Get(':id')
  async findOne(
    @Req() { user }: AuthenticatedRequest,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return { reservation: await this.reservations.findOne(user.id, id) };
  }

  /** The code to show on arrival. */
  @Get(':id/qr-code')
  @Header('Cache-Control', 'no-store')
  async qrCode(
    @Req() { user }: AuthenticatedRequest,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return new StreamableFile(await this.qr.image(user.id, id), {
      type: 'image/png',
    });
  }

  @Get(':id/options')
  async findOptions(
    @Req() { user }: AuthenticatedRequest,
    @Param('id', ParseIdPipe) id: number,
    @Query() search: SearchDto,
  ) {
    return { rooms: await this.reservations.findOptions(user.id, id, search) };
  }

  @Put(':id')
  async change(
    @Req() { user }: AuthenticatedRequest,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ConfirmStayDto,
  ) {
    return { reservation: await this.reservations.change(user.id, id, dto) };
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/cancel')
  async cancel(
    @Req() { user }: AuthenticatedRequest,
    @Param('id', ParseIdPipe) id: number,
  ) {
    const reservation = await this.reservations.cancel(user.id, id);
    this.mail.send(cancellationMail(user, reservation));
    return { reservation };
  }
}
