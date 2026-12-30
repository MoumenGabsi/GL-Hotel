import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import QRCode from 'qrcode';
import { DataSource } from 'typeorm';
import {
  Reservation,
  ReservationStatus,
} from '../../database/entities/index.js';
import { MailService } from '../mail/mail.service.js';
import { confirmationMail } from './reservation-mails.js';
import type { toReservationView } from './reservation-view.js';

/** The code a client shows on arrival: a link that only works for the staff, and says nothing about anybody. */
@Injectable()
export class CheckInQrService {
  private readonly logger = new Logger(CheckInQrService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly mail: MailService,
  ) {}

  /** As a PNG image. Only while the client is still expected. */
  async image(userId: number, id: number): Promise<Buffer> {
    const reservation = await this.dataSource.manager.findOne(Reservation, {
      where: { id, userId, status: ReservationStatus.Confirmed },
      select: { id: true, qrToken: true },
    });
    if (!reservation?.qrToken) {
      throw new NotFoundException('This reservation has no QR code.');
    }
    const site = this.config.get<string>(
      'FRONTEND_URL',
      'http://localhost:4200',
    );
    return QRCode.toBuffer(`${site}/reception/scan/${reservation.qrToken}`, {
      width: 480,
    });
  }

  /** The reservation is already saved: a problem here must not look like a failed booking. */
  async sendConfirmation(
    client: { id: number; name: string; email: string },
    reservation: ReturnType<typeof toReservationView>,
  ): Promise<void> {
    try {
      const content = await this.image(client.id, reservation.id);
      this.mail.send(confirmationMail(client, reservation, content));
    } catch (error) {
      this.logger.error(
        `Confirmation of ${reservation.number} not sent: ${String(error)}`,
      );
    }
  }
}
