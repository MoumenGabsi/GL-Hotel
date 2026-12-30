import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  DataSource,
  type EntityManager,
  type FindOptionsWhere,
  LessThan,
  LessThanOrEqual,
  MoreThanOrEqual,
  Not,
} from 'typeorm';
import { hotelToday } from '../../common/hotel-date.js';
import {
  Invoice,
  Reservation,
  ReservationStatus,
} from '../../database/entities/index.js';
import { balance } from '../billing/invoice-view.js';
import { toReceptionSummary } from '../reservations/reception-view.js';
import { RoomStatusService } from '../rooms/room-status.service.js';

const { Cancelled, CheckedIn, CheckedOut, Confirmed } = ReservationStatus;

/** Arrivals and departures. The reservation and its room always change together. */
@Injectable()
export class FrontDeskService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly roomStatus: RoomStatusService,
  ) {}

  /** Today's, with the guests still expected from the days before and those who should have left. */
  async today() {
    const date = hotelToday();
    const [arrivals, departures] = await Promise.all([
      this.list([
        { checkIn: date, status: Not(Cancelled) },
        {
          checkIn: LessThan(date),
          checkOut: MoreThanOrEqual(date),
          status: Confirmed,
        },
      ]),
      this.list([
        { checkOut: LessThanOrEqual(date), status: CheckedIn },
        { checkOut: date, status: CheckedOut },
      ]),
    ]);
    return { date, arrivals, departures };
  }

  /** The reservation of a scanned QR code. */
  async findByToken(qrToken: string): Promise<number> {
    const reservation = await this.dataSource.manager.findOne(Reservation, {
      where: { qrToken },
      select: { id: true },
    });
    if (!reservation) {
      throw new NotFoundException('This QR code matches no reservation.');
    }
    return reservation.id;
  }

  /** The room must be free: not still occupied, nor waiting to be cleaned. */
  checkIn(id: number): Promise<void> {
    return this.dataSource.transaction(async (db) => {
      const { status, checkIn, checkOut, roomId } = await lock(db, id);
      if (status === Cancelled) {
        throw new ConflictException('This reservation is cancelled.');
      }
      if (status !== Confirmed) {
        throw new ConflictException(
          'The check-in of this stay is already done.',
        );
      }
      const today = hotelToday();
      if (today < checkIn) {
        throw new ConflictException(`This stay only starts on ${checkIn}.`);
      }
      // The departure day is accepted: a guest may arrive after midnight.
      if (today > checkOut) {
        throw new ConflictException(`This stay ended on ${checkOut}.`);
      }
      await this.roomStatus.occupy(db, roomId);
      await db.update(
        Reservation,
        { id },
        { status: CheckedIn, checkedInAt: new Date() },
      );
    });
  }

  /** Only once everything is paid. The room then waits to be cleaned. */
  checkOut(id: number): Promise<void> {
    return this.dataSource.transaction(async (db) => {
      const { status, roomId } = await lock(db, id);
      if (status === CheckedOut) {
        throw new ConflictException(
          'The check-out of this stay is already done.',
        );
      }
      if (status !== CheckedIn) {
        throw new ConflictException('This guest has not checked in.');
      }
      const invoice = await db.findOne(Invoice, {
        where: { reservationId: id },
        relations: { payments: true },
      });
      if (!invoice) {
        throw new ConflictException(
          'This stay has no invoice yet. Create it and record the payment first.',
        );
      }
      if (balance(invoice).status !== 'paid') {
        throw new ConflictException(
          'The invoice is not fully paid. Record the payment first.',
        );
      }
      await this.roomStatus.vacate(db, roomId);
      await db.update(
        Reservation,
        { id },
        { status: CheckedOut, checkedOutAt: new Date() },
      );
    });
  }

  private async list(where: FindOptionsWhere<Reservation>[]) {
    const reservations = await this.dataSource.manager.find(Reservation, {
      where,
      relations: {
        room: { type: true },
        user: true,
        invoice: { payments: true },
      },
      order: { room: { number: 'ASC' }, checkIn: 'ASC' },
      withDeleted: true,
    });
    return reservations.map((reservation) => ({
      ...toReceptionSummary(reservation),
      /** Null while there is no invoice. */
      payment: reservation.invoice && balance(reservation.invoice).status,
    }));
  }
}

/** The client cannot cancel at the same time. Always locked before the room. */
async function lock(db: EntityManager, id: number): Promise<Reservation> {
  const reservation = await db.findOne(Reservation, {
    where: { id },
    lock: { mode: 'pessimistic_write' },
  });
  if (!reservation) throw new NotFoundException('Reservation not found.');
  return reservation;
}
