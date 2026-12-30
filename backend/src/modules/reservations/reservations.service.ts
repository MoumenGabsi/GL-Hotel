import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import {
  databaseRefusal,
  EXCLUSION_VIOLATION,
} from '../../common/database-error.js';
import { newQrToken } from '../../common/qr-token.js';
import { hotelToday } from '../../common/hotel-date.js';
import {
  Invoice,
  Reservation,
  ReservationNight,
  ReservationSource,
  ReservationStatus,
  Room,
} from '../../database/entities/index.js';
import { AvailabilityService } from '../availability/availability.service.js';
import type { SearchDto } from '../availability/dto/search.dto.js';
import { checkStayDates } from '../availability/stay-dates.js';
import { PricingService } from '../pricing/pricing.service.js';
import type { StayPrice } from '../pricing/stay-price.js';
import { lockRoom } from '../rooms/lock-room.js';
import { changeDeadline } from './change-deadline.js';
import type { ConfirmStayDto, StayDto } from './dto/reservation.dto.js';
import { type HistoryGroup, historyGroup } from './history.js';
import { newReservationNumber } from './reservation-number.js';
import { canChange, toReservationView } from './reservation-view.js';

/** A client account, or a guest without one booked by the staff (GH-17). */
export type Customer =
  { userId: number } | { guestName: string; guestPhone: string };

export interface Booking extends Pick<
  StayDto,
  'roomId' | 'checkIn' | 'checkOut' | 'guests'
> {
  customer: Customer;
  source: ReservationSource;
  /** Staff member who makes the booking, if any. */
  createdById?: number;
  /** The total shown before confirming: refused if it is no longer the right one. */
  expectedTotalMillimes?: number;
}

const DEFAULT_DEADLINE_HOURS = 48;

/** The only place that creates and changes reservations, for every source. */
@Injectable()
export class ReservationsService {
  /** How long before the arrival day a client can still change or cancel. */
  private readonly deadlineHours: number;

  constructor(
    config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly availability: AvailabilityService,
    private readonly pricing: PricingService,
  ) {
    const hours = config.get<string>('CANCELLATION_DEADLINE_HOURS');
    this.deadlineHours = hours ? Number(hours) : DEFAULT_DEADLINE_HOURS;
    if (!(this.deadlineHours >= 0)) {
      throw new Error('CANCELLATION_DEADLINE_HOURS must be 0 or more.');
    }
  }

  /** What the stay would cost, to show before confirming. Refuses a stay that cannot be booked. */
  async quote(stay: StayDto) {
    checkStayDates(stay.checkIn, stay.checkOut);
    const db = this.dataSource.manager;
    const room = await db.findOne(Room, {
      where: { id: stay.roomId },
      relations: { type: true },
    });
    if (!room) throw new NotFoundException('Room not found.');
    const price = await this.priceIfFree(db, room, stay);
    return {
      room: { id: room.id, number: room.number, type: room.type },
      checkIn: stay.checkIn,
      checkOut: stay.checkOut,
      guests: stay.guests,
      nights: price.nights.map(
        ({ night, basePriceMillimes, priceMillimes }) => ({
          night,
          basePriceMillimes,
          priceMillimes,
        }),
      ),
      totalMillimes: price.totalMillimes,
      usualTotalMillimes: price.usualTotalMillimes,
      changeableUntil: changeDeadline(stay.checkIn, this.deadlineHours),
    };
  }

  /** Books the room and freezes the price of each night. Returns the reservation as the API shows it. */
  async book(booking: Booking) {
    const { roomId, checkIn, checkOut, guests, customer } = booking;
    checkStayDates(checkIn, checkOut);
    return explainOverlap(() =>
      this.dataSource.transaction(async (db) => {
        // Simultaneous bookings of the same room wait here, one after the other.
        const room = await lockRoom(db, roomId);
        const price = await this.priceIfFree(db, room, booking);
        checkExpectedTotal(price, booking.expectedTotalMillimes);
        const { id } = await db.save(
          db.create(Reservation, {
            number: await freeNumber(db),
            ...customer,
            createdById: booking.createdById ?? null,
            source: booking.source,
            roomId,
            checkIn,
            checkOut,
            guests,
            totalMillimes: price.totalMillimes,
            qrToken: newQrToken(),
          }),
        );
        await saveNights(db, id, price);
        return this.findView(db, id);
      }),
    );
  }

  /** Not found also when it belongs to somebody else. */
  findOne(userId: number, id: number) {
    return this.findView(this.dataSource.manager, id, userId);
  }

  /** The client's reservations: the next stay first, then the most recent ones. */
  async findHistory(userId: number) {
    const reservations = await this.dataSource.manager.find(Reservation, {
      where: { userId },
      relations: { nights: true, invoice: true, room: { type: true } },
      order: { checkIn: 'DESC', id: 'DESC' },
      // Past stays keep their room, even deleted.
      withDeleted: true,
    });
    const today = hotelToday();
    const group = (name: HistoryGroup) =>
      reservations
        .filter((reservation) => historyGroup(reservation, today) === name)
        .map((reservation) =>
          toReservationView(reservation, this.deadlineHours),
        );
    return {
      upcoming: group('upcoming').reverse(),
      past: group('past'),
      cancelled: group('cancelled'),
    };
  }

  /** The rooms a reservation can move to on given dates, its own included, with the new total. */
  async findOptions(userId: number, id: number, search: SearchDto) {
    const reservation = await this.dataSource.manager.findOne(Reservation, {
      where: { id, userId },
      relations: { nights: true, invoice: true },
    });
    if (!reservation) throw reservationNotFound();
    this.checkChangeable(reservation);
    const rooms = await this.availability.search(search, {
      exceptReservationId: id,
    });
    return rooms.map((room) =>
      isSameStay(reservation, { ...search, roomId: room.id })
        ? { ...room, stay: frozenTotals(reservation) }
        : room,
    );
  }

  /** Other dates or another room are priced again, every night; more or fewer guests alone are not. */
  async change(
    userId: number,
    id: number,
    { expectedTotalMillimes, ...stay }: ConfirmStayDto,
  ) {
    checkStayDates(stay.checkIn, stay.checkOut);
    return explainOverlap(() =>
      this.dataSource.transaction(async (db) => {
        const reservation = await lockOwn(db, userId, id);
        this.checkChangeable(reservation);
        const room = await lockRoom(db, stay.roomId);
        const { roomId, checkIn, checkOut, guests } = stay;
        if (isSameStay(reservation, stay)) {
          checkCapacity(room, guests);
          checkExpectedTotal(reservation, expectedTotalMillimes);
          await db.update(Reservation, { id }, { guests });
        } else {
          const price = await this.priceIfFree(db, room, stay, id);
          checkExpectedTotal(price, expectedTotalMillimes);
          const { totalMillimes } = price;
          await db.update(
            Reservation,
            { id },
            { roomId, checkIn, checkOut, guests, totalMillimes },
          );
          await db.delete(ReservationNight, { reservationId: id });
          await saveNights(db, id, price);
        }
        return this.findView(db, id);
      }),
    );
  }

  /** Frees the dates; the reservation itself is kept. */
  cancel(userId: number, id: number) {
    return this.dataSource.transaction(async (db) => {
      this.checkChangeable(await lockOwn(db, userId, id));
      await db.update(
        Reservation,
        { id },
        { status: ReservationStatus.Cancelled, cancelledAt: new Date() },
      );
      return this.findView(db, id);
    });
  }

  private checkChangeable(reservation: Reservation): void {
    if (reservation.status === ReservationStatus.Cancelled) {
      throw new ConflictException('This reservation is already cancelled.');
    }
    if (reservation.status !== ReservationStatus.Confirmed) {
      throw new ConflictException('This stay has already started.');
    }
    if (reservation.invoice) {
      throw new ConflictException(
        'This reservation is already invoiced. Contact the reception to change it.',
      );
    }
    if (!canChange(reservation, this.deadlineHours)) {
      throw new ConflictException(
        `A reservation can only be changed or cancelled up to ${this.deadlineHours} hours before the arrival day.`,
      );
    }
  }

  private async findView(db: EntityManager, id: number, userId?: number) {
    const reservation = await db.findOne(Reservation, {
      where: { id, ...(userId !== undefined && { userId }) },
      relations: { nights: true, invoice: true, room: { type: true } },
      // The room may have been deleted since.
      withDeleted: true,
    });
    if (!reservation) throw reservationNotFound();
    return toReservationView(reservation, this.deadlineHours);
  }

  private async priceIfFree(
    db: EntityManager,
    room: Room,
    { checkIn, checkOut, guests }: StayDto,
    exceptReservationId?: number,
  ): Promise<StayPrice> {
    checkCapacity(room, guests);
    const free = await this.availability.isFree(room.id, checkIn, checkOut, {
      db,
      exceptReservationId,
    });
    if (!free) throw roomTaken();
    return this.pricing.quoteStay(room.id, checkIn, checkOut, db);
  }
}

const roomTaken = () =>
  new ConflictException('This room is no longer available on these dates.');

const reservationNotFound = () =>
  new NotFoundException('Reservation not found.');

function checkCapacity(room: Room, guests: number): void {
  if (guests > room.capacity) {
    throw new BadRequestException(
      `Room ${room.number} is too small for ${guests} guests.`,
    );
  }
}

const isSameStay = (
  reservation: Reservation,
  { roomId, checkIn, checkOut }: Omit<StayDto, 'guests'>,
): boolean =>
  reservation.roomId === roomId &&
  reservation.checkIn === checkIn &&
  reservation.checkOut === checkOut;

const frozenTotals = ({ totalMillimes, nights }: Reservation) => ({
  totalMillimes,
  usualTotalMillimes: nights.reduce(
    (sum, night) => sum + night.basePriceMillimes,
    0,
  ),
});

/** Until the transaction ends, nobody else can change it. Always locked before a room. */
async function lockOwn(
  db: EntityManager,
  userId: number,
  id: number,
): Promise<Reservation> {
  const reservation = await db.findOne(Reservation, {
    where: { id, userId },
    lock: { mode: 'pessimistic_write' },
  });
  if (!reservation) throw reservationNotFound();
  // Issuing an invoice takes the same lock. Not joined: only one table can be locked here.
  reservation.invoice = await db.findOneBy(Invoice, { reservationId: id });
  return reservation;
}

function checkExpectedTotal(
  { totalMillimes }: Pick<StayPrice, 'totalMillimes'>,
  expected: number | undefined,
): void {
  if (expected !== undefined && expected !== totalMillimes) {
    throw new ConflictException(
      'The price has changed. Check the new total before you confirm.',
    );
  }
}

/** The column is unique too; this only avoids failing on the rare repeat. */
async function freeNumber(db: EntityManager): Promise<string> {
  let number: string;
  do number = newReservationNumber();
  while (await db.existsBy(Reservation, { number }));
  return number;
}

const saveNights = (
  db: EntityManager,
  reservationId: number,
  { nights }: StayPrice,
) =>
  db.insert(
    ReservationNight,
    nights.map((night) => ({ reservationId, ...night })),
  );

/** The database has the last word on double bookings, whatever wrote the other stay. */
async function explainOverlap<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (databaseRefusal(error).code === EXCLUSION_VIOLATION) throw roomTaken();
    throw error;
  }
}
