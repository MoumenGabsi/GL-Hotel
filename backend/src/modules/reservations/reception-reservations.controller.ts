import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { UserRole } from '../../database/entities/index.js';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { RequireRole } from '../auth/roles.guard.js';
import { UsersService } from '../users/users.service.js';
import {
  ClientSearchDto,
  DeskReservationDto,
  ReservationSearchDto,
} from './dto/desk-reservation.dto.js';
import { StayDto } from './dto/reservation.dto.js';
import { CheckInQrService } from './check-in-qr.service.js';
import { ReceptionService } from './reception.service.js';
import { ReservationsService } from './reservations.service.js';

/** Desk bookings made by staff, on site or by phone. Reuses the same booking rules as online. */
@Controller('reception')
@RequireRole(UserRole.Receptionist, UserRole.Admin)
export class ReceptionReservationsController {
  constructor(
    private readonly reservations: ReservationsService,
    private readonly users: UsersService,
    private readonly reception: ReceptionService,
    private readonly qr: CheckInQrService,
  ) {}

  /** Find an existing client account by name, email or phone. */
  @Get('clients')
  async searchClients(@Query() { query, limit }: ClientSearchDto) {
    const clients = await this.users.searchClients(query ?? '', limit ?? 8);
    return { clients: clients.map((user) => this.users.toClientSummary(user)) };
  }

  /** Same price/availability quote as online, for the desk. */
  @Get('reservations/quote')
  async quote(@Query() dto: StayDto) {
    return { quote: await this.reservations.quote(dto) };
  }

  @Get('reservations')
  async search(@Query() { query }: ReservationSearchDto) {
    return { reservations: await this.reception.search(query) };
  }

  @Get('reservations/:id')
  async findOne(@Param('id', ParseIdPipe) id: number) {
    return { reservation: await this.reception.findOne(id) };
  }

  @Post('reservations')
  async book(
    @Req() { user }: AuthenticatedRequest,
    @Body() dto: DeskReservationDto,
  ) {
    const { client, customer } = await this.resolveCustomer(dto);
    const reservation = await this.reservations.book({
      roomId: dto.roomId,
      checkIn: dto.checkIn,
      checkOut: dto.checkOut,
      guests: dto.guests,
      expectedTotalMillimes: dto.expectedTotalMillimes,
      source: dto.source,
      createdById: user.id,
      customer,
    });
    // Guests without an account have no e-mail address.
    if (client) await this.qr.sendConfirmation(client, reservation);
    return { reservation };
  }

  private async resolveCustomer(dto: DeskReservationDto) {
    if (dto.userId !== undefined) {
      if (dto.guestName !== undefined || dto.guestPhone !== undefined) {
        throw new BadRequestException(
          'Provide either an existing client or guest details, not both.',
        );
      }
      const client = await this.users.findActiveClientById(dto.userId);
      if (!client) throw new NotFoundException('Client account not found.');
      return { client, customer: { userId: client.id } };
    }
    return {
      customer: {
        guestName: dto.guestName!.trim(),
        guestPhone: dto.guestPhone!.trim(),
      },
    };
  }
}
