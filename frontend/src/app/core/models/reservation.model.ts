import { StaySearch } from './availability.model';
import { RoomType } from './room.model';

export interface Stay extends StaySearch {
  roomId: number;
}

export interface StayNight {
  /** YYYY-MM-DD */
  night: string;
  /** Before promotion. */
  basePriceMillimes: number;
  priceMillimes: number;
}

/** What a stay costs, before it is booked. */
export interface Quote extends StaySearch {
  room: { id: number; number: string; type: RoomType };
  nights: StayNight[];
  totalMillimes: number;
  /** Without promotions. */
  usualTotalMillimes: number;
  /** The last moment to change or cancel it. */
  changeableUntil: string;
}

export type ReservationStatus = 'confirmed' | 'checked_in' | 'checked_out' | 'cancelled';

export interface Reservation extends Quote {
  id: number;
  number: string;
  status: ReservationStatus;
  /** Whether the client can still change or cancel it. */
  canChange: boolean;
}

export interface ReservationHistory {
  /** Current stays included, the next one first. */
  upcoming: Reservation[];
  /** The most recent first, like the cancelled ones. */
  past: Reservation[];
  cancelled: Reservation[];
}

export const STATUS_LABELS: Record<ReservationStatus, string> = {
  confirmed: 'Confirmed',
  checked_in: 'Checked in',
  checked_out: 'Completed',
  cancelled: 'Cancelled',
};
