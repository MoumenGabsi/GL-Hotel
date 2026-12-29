import { Room } from './room.model';

export interface StaySearch {
  /** YYYY-MM-DD */
  checkIn: string;
  /** Departure day: its night is not part of the stay. */
  checkOut: string;
  guests: number;
}

/** Those left out let every room through. */
export interface RoomFilters {
  /** Limits on the average price of a night, promotions included. */
  minPriceMillimes?: number;
  maxPriceMillimes?: number;
  typeId?: number;
  /** The room must have them all. */
  amenityIds?: number[];
}

/** Without tonight's offer: the total already has the promotions of the dates searched. */
export interface AvailableRoom extends Omit<Room, 'currentOffer'> {
  stay: {
    totalMillimes: number;
    usualTotalMillimes: number;
  };
}
