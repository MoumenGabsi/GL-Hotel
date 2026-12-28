import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  DataSource,
  type EntityManager,
  IsNull,
  LessThanOrEqual,
  MoreThanOrEqual,
} from 'typeorm';
import { hotelToday, nightsBetween } from '../../common/hotel-date.js';
import { Promotion, Room, RoomType } from '../../database/entities/index.js';
import { priceNight, priceStay, type StayPrice } from './stay-price.js';

/** Tonight's price of a room, when a promotion lowers it. */
export interface CurrentOffer {
  name: string;
  /** Last discounted night, YYYY-MM-DD. */
  endsOn: string;
  priceMillimes: number;
}

/** The only place where prices are worked out. */
@Injectable()
export class PricingService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * Price of each night of a stay, and their total. Dates are YYYY-MM-DD; the departure day is not a night.
   * To book, call it with the manager of the transaction that locked the room, then save what it returns.
   */
  async quoteStay(
    roomId: number,
    checkIn: string,
    checkOut: string,
    db: EntityManager = this.dataSource.manager,
  ): Promise<StayPrice> {
    const room = await db.findOneBy(Room, { id: roomId });
    if (!room) throw new NotFoundException('Room not found.');
    const quotes = await this.quoteRooms([room], checkIn, checkOut, db);
    return quotes.get(roomId)!;
  }

  /** The same for several rooms already loaded, by room id. */
  async quoteRooms(
    rooms: Room[],
    checkIn: string,
    checkOut: string,
    db: EntityManager = this.dataSource.manager,
  ): Promise<Map<number, StayPrice>> {
    const nights = nightsBetween(checkIn, checkOut);
    if (!nights.length) {
      throw new BadRequestException('Departure must be after arrival.');
    }
    const promotions = await findPromotions(db, nights[0], nights.at(-1)!);
    return new Map(
      rooms.map((room) => [
        room.id,
        priceStay(
          room.pricePerNightMillimes,
          nights,
          promotions.filter((promotion) => covers(promotion, room)),
        ),
      ]),
    );
  }

  /** Finds tonight's offer for each room, to show it with the usual price. */
  async currentOffers(): Promise<(room: Room) => CurrentOffer | null> {
    const tonight = hotelToday();
    const promotions = await findPromotions(
      this.dataSource.manager,
      tonight,
      tonight,
    );
    return (room) => {
      const { priceMillimes, promotionId } = priceNight(
        room.pricePerNightMillimes,
        tonight,
        promotions.filter((promotion) => covers(promotion, room)),
      );
      const applied = promotions.find(({ id }) => id === promotionId);
      return applied
        ? { name: applied.name, endsOn: applied.endsOn, priceMillimes }
        : null;
    };
  }

  /** Gives every room of a type the same price. Returns how many rooms there are. */
  async setTypePrice(
    typeId: number,
    pricePerNightMillimes: number,
  ): Promise<number> {
    const db = this.dataSource.manager;
    if (!(await db.existsBy(RoomType, { id: typeId }))) {
      throw new NotFoundException('Room type not found.');
    }
    const { affected } = await db.update(
      Room,
      { typeId, deletedAt: IsNull() },
      { pricePerNightMillimes },
    );
    return affected ?? 0;
  }
}

/** Those with at least one night in the period, both ends included. */
const findPromotions = (db: EntityManager, from: string, to: string) =>
  db.find(Promotion, {
    where: { startsOn: LessThanOrEqual(to), endsOn: MoreThanOrEqual(from) },
    relations: { rooms: true, roomTypes: true },
    // The oldest wins when two give the same price.
    order: { id: 'ASC' },
  });

const covers = ({ rooms, roomTypes }: Promotion, room: Room): boolean =>
  rooms.some(({ id }) => id === room.id) ||
  roomTypes.some(({ id }) => id === room.typeId);
