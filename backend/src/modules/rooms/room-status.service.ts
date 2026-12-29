import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager, IsNull } from 'typeorm';
import { Room, RoomStatus } from '../../database/entities/index.js';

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
    return changeStatus(db, roomId, RoomStatus.Free, RoomStatus.Occupied);
  }

  /** For the check-out (GH-18), with the manager of the transaction that changes the reservation. */
  vacate(db: EntityManager, roomId: number): Promise<void> {
    return changeStatus(db, roomId, RoomStatus.Occupied, RoomStatus.ToClean);
  }

  markClean(roomId: number) {
    return this.changeByHand(roomId, RoomStatus.ToClean, RoomStatus.Free);
  }

  /** Corrects a room marked clean by mistake, or one that got dirty while free. */
  markToClean(roomId: number) {
    return this.changeByHand(roomId, RoomStatus.Free, RoomStatus.ToClean);
  }

  private async changeByHand(roomId: number, from: RoomStatus, to: RoomStatus) {
    const db = this.dataSource.manager;
    await changeStatus(db, roomId, from, to);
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
  from: RoomStatus,
  to: RoomStatus,
): Promise<void> {
  const { affected } = await db.update(
    Room,
    { id, status: from, deletedAt: IsNull() },
    { status: to },
  );
  if (affected) return;
  const room = await db.findOneBy(Room, { id });
  if (!room) throw new NotFoundException('Room not found.');
  throw new ConflictException(
    room.status === to
      ? `Room ${room.number} is already ${LABELS[to]}.`
      : `Room ${room.number} is ${LABELS[room.status]}: it cannot become ${LABELS[to]}.`,
  );
}

/** What the API returns. */
const toStatusView = ({ id, number, type, status }: Room) => ({
  id,
  number,
  type,
  status,
});
