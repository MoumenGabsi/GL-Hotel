import { NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { Room } from '../../database/entities/index.js';

/** Until the transaction ends, nobody else can change, delete or book the room. Refuses a deleted one. */
export async function lockRoom(db: EntityManager, id: number): Promise<Room> {
  const room = await db.findOne(Room, {
    where: { id },
    lock: { mode: 'pessimistic_write' },
  });
  if (!room) throw new NotFoundException('Room not found.');
  return room;
}
