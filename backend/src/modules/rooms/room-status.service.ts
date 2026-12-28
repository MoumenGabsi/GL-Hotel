import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager, IsNull } from 'typeorm';
import { Room, RoomStatus } from '../../database/entities/index.js';

/** The only status a room can come from: free, occupied, to clean, then free again. */
const PREVIOUS: Record<RoomStatus, RoomStatus> = {
  [RoomStatus.Occupied]: RoomStatus.Free,
  [RoomStatus.ToClean]: RoomStatus.Occupied,
  [RoomStatus.Free]: RoomStatus.ToClean,
};

const LABELS: Record<RoomStatus, string> = {
  [RoomStatus.Free]: 'free',
  [RoomStatus.Occupied]: 'occupied',
  [RoomStatus.ToClean]: 'waiting to be cleaned',
};

const { compare } = new Intl.Collator('en', { numeric: true });

/**
 * State of the rooms right now, and the only place that changes it.
 * It says nothing about other dates: availability comes from the reservations.
 */
@Injectable()
export class RoomStatusService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async findAll() {
    const rooms = await this.dataSource.manager.find(Room, {
      relations: { type: true },
    });
    return rooms
      .sort((a, b) => compare(a.number, b.number))
      .map((room) => toStatusView(room));
  }

  /** For the check-in (GH-18), with the manager of the transaction that changes the reservation. */
  occupy(db: EntityManager, roomId: number): Promise<void> {
    return changeStatus(db, roomId, RoomStatus.Occupied);
  }

  /** For the check-out (GH-18), with the manager of the transaction that changes the reservation. */
  vacate(db: EntityManager, roomId: number): Promise<void> {
    return changeStatus(db, roomId, RoomStatus.ToClean);
  }

  async markClean(roomId: number) {
    const db = this.dataSource.manager;
    await changeStatus(db, roomId, RoomStatus.Free);
    const room = await db.findOneOrFail(Room, {
      where: { id: roomId },
      relations: { type: true },
      withDeleted: true,
    });
    return toStatusView(room);
  }
}

/** Checks and changes in one query, so only one of several simultaneous requests succeeds. */
async function changeStatus(
  db: EntityManager,
  id: number,
  status: RoomStatus,
): Promise<void> {
  const { affected } = await db.update(
    Room,
    { id, status: PREVIOUS[status], deletedAt: IsNull() },
    { status },
  );
  if (affected) return;
  const room = await db.findOneBy(Room, { id });
  if (!room) throw new NotFoundException('Room not found.');
  throw new ConflictException(
    room.status === status
      ? `Room ${room.number} is already ${LABELS[status]}.`
      : `Room ${room.number} is ${LABELS[room.status]}: it cannot become ${LABELS[status]}.`,
  );
}

/** What the API returns. */
const toStatusView = ({ id, number, type, status }: Room) => ({
  id,
  number,
  type,
  status,
});
