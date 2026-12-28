import { RoomType } from './room.model';

/** State of a room right now; it says nothing about other dates. */
export type RoomStatus = 'free' | 'occupied' | 'to_clean';

export interface RoomWithStatus {
  id: number;
  number: string;
  type: RoomType;
  status: RoomStatus;
}
