import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager, IsNull } from 'typeorm';
import { nightsBetween } from '../../common/hotel-date.js';
import { Room, RoomType } from '../../database/entities/index.js';
import { priceStay, type StayPrice } from './stay-price.js';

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
    const nights = nightsBetween(checkIn, checkOut);
    if (!nights.length) {
      throw new BadRequestException('Departure must be after arrival.');
    }
    const room = await db.findOneBy(Room, { id: roomId });
    if (!room) throw new NotFoundException('Room not found.');
    return priceStay(room.pricePerNightMillimes, nights);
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
