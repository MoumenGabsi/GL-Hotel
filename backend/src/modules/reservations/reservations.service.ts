import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import {
  databaseRefusal,
  EXCLUSION_VIOLATION,
} from '../../common/database-error.js';
import {
  Reservation,
  ReservationNight,
  ReservationSource,
  Room,
} from '../../database/entities/index.js';
import { AvailabilityService } from '../availability/availability.service.js';
import { checkStayDates } from '../availability/stay-dates.js';
import { PricingService } from '../pricing/pricing.service.js';
import type { StayPrice } from '../pricing/stay-price.js';
import { lockRoom } from '../rooms/lock-room.js';
import type { StayDto } from './dto/reservation.dto.js';
import { newReservationNumber } from './reservation-number.js';
import { toReservationView } from './reservation-view.js';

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

/** The only place that creates reservations, for every source. */
@Injectable()
export class ReservationsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly availability: AvailabilityService,
    private readonly pricing: PricingService,
  ) {}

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
          }),
        );
        await saveNights(db, id, price);
        return findView(db, id);
      }),
    );
  }

  /** Not found also when it belongs to somebody else. */
  findOne(userId: number, id: number) {
    return findView(this.dataSource.manager, id, userId);
  }

  private async priceIfFree(
    db: EntityManager,
    room: Room,
    { checkIn, checkOut, guests }: StayDto,
  ): Promise<StayPrice> {
    if (guests > room.capacity) {
      throw new BadRequestException(
        `Room ${room.number} is too small for ${guests} guests.`,
      );
    }
    if (!(await this.availability.isFree(room.id, checkIn, checkOut, { db }))) {
      throw roomTaken();
    }
    return this.pricing.quoteStay(room.id, checkIn, checkOut, db);
  }
}

const roomTaken = () =>
  new ConflictException('This room is no longer available on these dates.');

function checkExpectedTotal(
  { totalMillimes }: StayPrice,
  expected: number | undefined,
): void {
  if (expected !== undefined && expected !== totalMillimes) {
    throw new ConflictException(
      'The price has changed. Check the new total before you confirm.',
    );
  }
}

async function findView(db: EntityManager, id: number, userId?: number) {
  const reservation = await db.findOne(Reservation, {
    where: { id, ...(userId !== undefined && { userId }) },
    relations: { nights: true, room: { type: true } },
    // The room may have been deleted since.
    withDeleted: true,
  });
  if (!reservation) throw new NotFoundException('Reservation not found.');
  return toReservationView(reservation);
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
