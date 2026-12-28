import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager, In } from 'typeorm';
import {
  DiscountType,
  Promotion,
  Room,
  RoomType,
} from '../../database/entities/index.js';
import { discountedPrice } from '../pricing/stay-price.js';
import type { PromotionDto } from './dto/promotion.dto.js';

const { compare } = new Intl.Collator('en', { numeric: true });

@Injectable()
export class PromotionsService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** The latest first. */
  async findAll() {
    const promotions = await this.dataSource.manager.find(Promotion, {
      relations: { rooms: true, roomTypes: true },
      order: { startsOn: 'DESC', id: 'DESC' },
    });
    return promotions.map((promotion) => toPromotionView(promotion));
  }

  async findOne(id: number) {
    const promotion = await this.dataSource.manager.findOne(Promotion, {
      where: { id },
      relations: { rooms: true, roomTypes: true },
    });
    if (!promotion) throw promotionNotFound();
    return toPromotionView(promotion);
  }

  async create(dto: PromotionDto) {
    const { id } = await this.dataSource.transaction(async (db) =>
      db.save(db.create(Promotion, await checked(db, dto))),
    );
    return this.findOne(id);
  }

  async replace(id: number, dto: PromotionDto) {
    await this.dataSource.transaction(async (db) => {
      const promotion = await db.findOne(Promotion, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!promotion) throw promotionNotFound();
      await db.save(Object.assign(promotion, await checked(db, dto)));
    });
    return this.findOne(id);
  }

  /** Nights already booked keep their price; the database only forgets where it came from. */
  async remove(id: number): Promise<void> {
    const { affected } = await this.dataSource.manager.delete(Promotion, {
      id,
    });
    if (!affected) throw promotionNotFound();
  }
}

const promotionNotFound = () => new NotFoundException('Promotion not found.');

/** Checks the fields against each other and against the rooms, and gives what to save. */
async function checked(
  db: EntityManager,
  { roomIds, roomTypeIds, ...columns }: PromotionDto,
) {
  if (columns.endsOn < columns.startsOn) {
    throw new BadRequestException('The last night is before the first one.');
  }
  if (
    columns.discountType === DiscountType.Percentage &&
    columns.discountValue >= 100
  ) {
    throw new BadRequestException('A percentage must be from 1 to 99.');
  }
  if (!roomIds.length && !roomTypeIds.length) {
    throw new BadRequestException('Choose at least one room or room type.');
  }
  // Deleted rooms are not found.
  const rooms = await db.findBy(Room, { id: In(roomIds) });
  if (rooms.length < roomIds.length) {
    throw new BadRequestException('One of these rooms does not exist.');
  }
  const roomTypes = await db.findBy(RoomType, { id: In(roomTypeIds) });
  if (roomTypes.length < roomTypeIds.length) {
    throw new BadRequestException('One of these room types does not exist.');
  }

  const covered = [
    ...rooms,
    ...(await db.findBy(Room, { typeId: In(roomTypeIds) })),
  ];
  const free = covered.find(
    (room) => discountedPrice(room.pricePerNightMillimes, columns) <= 0,
  );
  if (free) {
    throw new BadRequestException(
      `This discount is too large for room ${free.number}: its price must stay above 0.`,
    );
  }
  return { ...columns, rooms, roomTypes };
}

/** What the API returns. */
function toPromotionView(promotion: Promotion) {
  return {
    id: promotion.id,
    name: promotion.name,
    discountType: promotion.discountType,
    discountValue: promotion.discountValue,
    startsOn: promotion.startsOn,
    endsOn: promotion.endsOn,
    rooms: promotion.rooms
      .map(({ id, number }) => ({ id, number }))
      .sort((a, b) => compare(a.number, b.number)),
    roomTypes: promotion.roomTypes
      .map(({ id, name }) => ({ id, name }))
      .sort((a, b) => compare(a.name, b.name)),
  };
}
