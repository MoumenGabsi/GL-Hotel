import { Room } from './room.model';

export interface StaySearch {
  /** YYYY-MM-DD */
  checkIn: string;
  /** Departure day: its night is not part of the stay. */
  checkOut: string;
  guests: number;
}

/** Without tonight's offer: the total already has the promotions of the dates searched. */
export interface AvailableRoom extends Omit<Room, 'currentOffer'> {
  stay: {
    totalMillimes: number;
    usualTotalMillimes: number;
  };
}
