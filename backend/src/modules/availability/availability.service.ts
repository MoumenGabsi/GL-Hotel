import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  DataSource,
  type EntityManager,
  LessThan,
  MoreThan,
  Not,
} from 'typeorm';
import {
  Reservation,
  ReservationStatus,
  Room,
} from '../../database/entities/index.js';
import { PricingService } from '../pricing/pricing.service.js';
import type { StayPrice } from '../pricing/stay-price.js';
import { toRoomView } from '../rooms/room-view.js';
import type { SearchDto } from './dto/search.dto.js';
import { checkStayDates } from './stay-dates.js';

const { compare } = new Intl.Collator('en', { numeric: true });

/**
 * Which rooms are free on given dates. Only the reservations tell, never the current status of a room.
 * Same rule as the reservations_no_overlap constraint: two stays may share a departure and arrival day.
 */
@Injectable()
export class AvailabilityService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly pricing: PricingService,
  ) {}

  /**
   * The rooms free for the whole stay, large enough and matching every filter, the cheapest stay first.
   * To move a reservation (GH-15), pass its id, as for `isFree`.
   */
  async search(
    search: SearchDto,
    { exceptReservationId }: { exceptReservationId?: number } = {},
  ) {
    const { checkIn, checkOut, guests } = search;
    checkStayDates(checkIn, checkOut);
    checkPriceRange(search);
    const rooms = await this.findFreeRooms(
      checkIn,
      checkOut,
      guests,
      exceptReservationId,
    );
    const quotes = await this.pricing.quoteRooms(rooms, checkIn, checkOut);
    return rooms
      .filter((room) => matches(room, quotes.get(room.id)!, search))
      .map((room) => {
        const { totalMillimes, usualTotalMillimes } = quotes.get(room.id)!;
        return {
          ...toRoomView(room),
          stay: { totalMillimes, usualTotalMillimes },
        };
      })
      .sort(
        (a, b) =>
          a.stay.totalMillimes - b.stay.totalMillimes ||
          compare(a.number, b.number),
      );
  }

  /**
   * Whether no other stay takes the room. To book, lock the room first and pass the manager of that transaction.
   * To move a reservation (GH-15), pass its id: it does not get in its own way.
   */
  async isFree(
    roomId: number,
    checkIn: string,
    checkOut: string,
    {
      db = this.dataSource.manager,
      exceptReservationId,
    }: { db?: EntityManager; exceptReservationId?: number } = {},
  ): Promise<boolean> {
    const taken = await db.existsBy(Reservation, {
      roomId,
      status: Not(ReservationStatus.Cancelled),
      checkIn: LessThan(checkOut),
      checkOut: MoreThan(checkIn),
      ...(exceptReservationId !== undefined && {
        id: Not(exceptReservationId),
      }),
    });
    return !taken;
  }

  private findFreeRooms(
    checkIn: string,
    checkOut: string,
    guests: number,
    exceptReservationId = 0, // No reservation has this id.
  ): Promise<Room[]> {
    const query = this.dataSource.manager.createQueryBuilder(Room, 'room');
    const overlapping = query
      .subQuery()
      .select('1')
      .from(Reservation, 'stay')
      .where('stay.roomId = room.id')
      .andWhere('stay.id <> :exceptReservationId')
      .andWhere('stay.status <> :cancelled')
      .andWhere('stay.checkIn < :checkOut')
      .andWhere('stay.checkOut > :checkIn');
    // Deleted rooms are left out by TypeORM.
    return query
      .innerJoinAndSelect('room.type', 'type')
      .leftJoinAndSelect('room.photos', 'photo')
      .leftJoinAndSelect('room.amenities', 'amenity')
      .where('room.capacity >= :guests', { guests })
      .andWhere(`NOT EXISTS ${overlapping.getQuery()}`, {
        exceptReservationId,
        cancelled: ReservationStatus.Cancelled,
        checkIn,
        checkOut,
      })
      .getMany();
  }
}

function checkPriceRange({ minPriceMillimes, maxPriceMillimes }: SearchDto) {
  if (
    minPriceMillimes !== undefined &&
    maxPriceMillimes !== undefined &&
    minPriceMillimes > maxPriceMillimes
  ) {
    throw new BadRequestException(
      'The highest price cannot be below the lowest.',
    );
  }
}

/** A filter left out lets every room through. */
function matches(
  room: Room,
  { nights, totalMillimes }: StayPrice,
  { minPriceMillimes, maxPriceMillimes, typeId, amenityIds }: SearchDto,
): boolean {
  // Limits multiplied rather than the total divided: nothing to round.
  const limit = (perNight: number) => perNight * nights.length;
  return (
    (typeId === undefined || room.typeId === typeId) &&
    (amenityIds ?? []).every((id) =>
      room.amenities.some((amenity) => amenity.id === id),
    ) &&
    totalMillimes >= limit(minPriceMillimes ?? 0) &&
    totalMillimes <= limit(maxPriceMillimes ?? Infinity)
  );
}
