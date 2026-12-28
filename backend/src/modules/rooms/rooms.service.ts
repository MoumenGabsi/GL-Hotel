import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager, MoreThanOrEqual } from 'typeorm';
import {
  databaseRefusal,
  FOREIGN_KEY_VIOLATION,
  UNIQUE_VIOLATION,
} from '../../common/database-error.js';
import { hotelToday } from '../../common/hotel-date.js';
import {
  Reservation,
  ReservationStatus,
  Room,
  RoomPhoto,
  RoomType,
} from '../../database/entities/index.js';
import {
  type CurrentOffer,
  PricingService,
} from '../pricing/pricing.service.js';
import type { CreateRoomDto, UpdateRoomDto } from './dto/room.dto.js';
import { PhotoStorage } from './photo-storage.service.js';

export const MAX_PHOTOS_PER_ROOM = 10;

const PHOTO_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export interface UploadedPhoto {
  /** Detected from the content, not the one the browser declared. */
  mimetype: string;
  buffer: Buffer;
}

const { compare } = new Intl.Collator('en', { numeric: true });

@Injectable()
export class RoomsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly storage: PhotoStorage,
    private readonly pricing: PricingService,
  ) {}

  async findAll() {
    const rooms = await this.dataSource.manager.find(Room, {
      relations: { type: true, photos: true, amenities: true },
    });
    const offerFor = await this.pricing.currentOffers();
    return rooms
      .sort((a, b) => compare(a.number, b.number))
      .map((room) => toRoomView(room, offerFor(room)));
  }

  findTypes(): Promise<RoomType[]> {
    return this.dataSource.manager.find(RoomType, { order: { name: 'ASC' } });
  }

  async findOne(id: number) {
    const room = await this.dataSource.manager.findOne(Room, {
      where: { id },
      relations: { type: true, photos: true, amenities: true },
    });
    if (!room) throw roomNotFound();
    const offerFor = await this.pricing.currentOffers();
    return toRoomView(room, offerFor(room));
  }

  async create(dto: CreateRoomDto) {
    const { id } = await explainRefusal(() =>
      this.dataSource.manager.save(
        this.dataSource.manager.create(Room, withAmenities(dto)),
      ),
    );
    return this.findOne(id);
  }

  async update(id: number, dto: UpdateRoomDto) {
    await explainRefusal(() =>
      this.dataSource.transaction(async (db) => {
        const room = await lockRoom(db, id);
        await db.save(Object.assign(room, withAmenities(dto)));
      }),
    );
    return this.findOne(id);
  }

  async remove(id: number): Promise<void> {
    await this.dataSource.transaction(async (db) => {
      // A booking being inserted holds a lock on its room: this waits for it.
      await lockRoom(db, id);
      const booked = await db.exists(Reservation, {
        where: [
          // Still there, even if the departure date has passed.
          { roomId: id, status: ReservationStatus.CheckedIn },
          {
            roomId: id,
            status: ReservationStatus.Confirmed,
            checkOut: MoreThanOrEqual(hotelToday()),
          },
        ],
      });
      if (booked) {
        throw new ConflictException(
          'This room has current or upcoming reservations and cannot be deleted.',
        );
      }
      await db.softDelete(Room, { id });
    });
  }

  async addPhotos(roomId: number, files: UploadedPhoto[]) {
    const keys: string[] = [];
    try {
      await this.dataSource.transaction(async (db) => {
        // Locked, so simultaneous uploads cannot exceed the limit together.
        await lockRoom(db, roomId);
        const existing = await db.findBy(RoomPhoto, { roomId });
        if (existing.length + files.length > MAX_PHOTOS_PER_ROOM) {
          throw new BadRequestException(
            `A room can have at most ${MAX_PHOTOS_PER_ROOM} photos.`,
          );
        }
        for (const { buffer, mimetype } of files) {
          keys.push(
            await this.storage.save(buffer, PHOTO_EXTENSIONS[mimetype]),
          );
        }
        const next = Math.max(-1, ...existing.map((p) => p.position)) + 1;
        await db.insert(
          RoomPhoto,
          keys.map((path, i) => ({ roomId, path, position: next + i })),
        );
      });
    } catch (error) {
      await Promise.all(keys.map((key) => this.storage.remove(key)));
      throw error;
    }
    return this.findOne(roomId);
  }

  async readPhoto(roomId: number, photoId: number) {
    const photo = await this.findPhoto(roomId, photoId);
    const content = await this.storage.read(photo.path);
    if (!content) throw photoNotFound();
    const extension = photo.path.split('.').pop();
    const type = Object.keys(PHOTO_EXTENSIONS).find(
      (mime) => PHOTO_EXTENSIONS[mime] === extension,
    );
    return { content, type: type ?? 'application/octet-stream' };
  }

  async removePhoto(roomId: number, photoId: number): Promise<void> {
    const photo = await this.findPhoto(roomId, photoId);
    await this.dataSource.manager.delete(RoomPhoto, { id: photo.id });
    await this.storage.remove(photo.path);
  }

  /** The join leaves out the photos of deleted rooms. */
  private async findPhoto(roomId: number, id: number): Promise<RoomPhoto> {
    const photo = await this.dataSource.manager
      .createQueryBuilder(RoomPhoto, 'photo')
      .innerJoin('photo.room', 'room', 'room.deletedAt IS NULL')
      .where('photo.id = :id AND photo.roomId = :roomId', { id, roomId })
      .getOne();
    if (!photo) throw photoNotFound();
    return photo;
  }
}

const roomNotFound = () => new NotFoundException('Room not found.');
const photoNotFound = () => new NotFoundException('Photo not found.');

/** Until the transaction ends, nobody else can change, delete or book the room. */
async function lockRoom(db: EntityManager, id: number): Promise<Room> {
  const room = await db.findOne(Room, {
    where: { id },
    lock: { mode: 'pessimistic_write' },
  });
  if (!room) throw roomNotFound();
  return room;
}

/** Names the amenities as TypeORM expects; without a list, they are left alone. */
function withAmenities({ amenityIds, ...columns }: UpdateRoomDto) {
  return amenityIds
    ? { ...columns, amenities: amenityIds.map((id) => ({ id })) }
    : columns;
}

/** Turns what the database refuses about a room into a clear answer. */
async function explainRefusal<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    const { code, table } = databaseRefusal(error);
    if (code === UNIQUE_VIOLATION) {
      throw new ConflictException('A room with this number already exists.');
    }
    if (code === FOREIGN_KEY_VIOLATION) {
      throw new BadRequestException(
        table === 'room_amenities'
          ? 'One of these amenities does not exist.'
          : 'This room type does not exist.',
      );
    }
    throw error;
  }
}

/** What the API returns. */
function toRoomView(room: Room, currentOffer: CurrentOffer | null) {
  return {
    id: room.id,
    number: room.number,
    type: room.type,
    capacity: room.capacity,
    description: room.description,
    pricePerNightMillimes: room.pricePerNightMillimes,
    currentOffer,
    amenities: [...room.amenities]
      .sort((a, b) => compare(a.name, b.name))
      .map(({ id, name }) => ({ id, name })),
    photos: [...room.photos]
      .sort((a, b) => a.position - b.position)
      .map(({ id }) => ({ id, url: `/api/rooms/${room.id}/photos/${id}` })),
  };
}
