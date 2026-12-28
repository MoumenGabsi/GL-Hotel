import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  databaseRefusal,
  UNIQUE_VIOLATION,
} from '../../common/database-error.js';
import { Amenity, Room } from '../../database/entities/index.js';
import type { AmenityDto } from './dto/amenity.dto.js';

export interface AmenityView {
  id: number;
  name: string;
  /** Rooms that have it, without the deleted ones. */
  roomCount: number;
}

@Injectable()
export class AmenitiesService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  findAll(): Promise<AmenityView[]> {
    return this.views().getRawMany<AmenityView>();
  }

  async create({ name }: AmenityDto): Promise<AmenityView> {
    const { id } = await refuseDuplicate(() =>
      this.dataSource.manager.save(Amenity, { name }),
    );
    return this.findOne(id);
  }

  async rename(id: number, { name }: AmenityDto): Promise<AmenityView> {
    await refuseDuplicate(() =>
      this.dataSource.manager.update(Amenity, { id }, { name }),
    );
    return this.findOne(id);
  }

  /** The database also takes it off the rooms that have it. */
  async remove(id: number): Promise<void> {
    const { affected } = await this.dataSource.manager.delete(Amenity, { id });
    if (!affected) throw amenityNotFound();
  }

  private async findOne(id: number): Promise<AmenityView> {
    const amenity = await this.views()
      .where('amenity.id = :id', { id })
      .getRawOne<AmenityView>();
    if (!amenity) throw amenityNotFound();
    return amenity;
  }

  private views() {
    return this.dataSource.manager
      .createQueryBuilder(Amenity, 'amenity')
      .leftJoin('room_amenities', 'link', 'link.amenity_id = amenity.id')
      .leftJoin(
        Room,
        'room',
        'room.id = link.room_id AND room.deletedAt IS NULL',
      )
      .select('amenity.id', 'id')
      .addSelect('amenity.name', 'name')
      .addSelect('COUNT(room.id)::int', 'roomCount')
      .groupBy('amenity.id')
      .orderBy('amenity.name');
  }
}

const amenityNotFound = () => new NotFoundException('Amenity not found.');

/** The column compares names without letter case, even for simultaneous requests. */
async function refuseDuplicate<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (databaseRefusal(error).code === UNIQUE_VIOLATION) {
      throw new ConflictException('An amenity with this name already exists.');
    }
    throw error;
  }
}
