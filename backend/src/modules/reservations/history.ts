import {
  type Reservation,
  ReservationStatus,
} from '../../database/entities/index.js';

export type HistoryGroup = 'upcoming' | 'past' | 'cancelled';

/**
 * Where a reservation goes in the client's history. `today` is the date at the hotel, YYYY-MM-DD.
 * A current stay is upcoming, up to its departure day or for as long as the guest has not checked out.
 */
export function historyGroup(
  { status, checkOut }: Pick<Reservation, 'status' | 'checkOut'>,
  today: string,
): HistoryGroup {
  switch (status) {
    case ReservationStatus.Cancelled:
      return 'cancelled';
    case ReservationStatus.CheckedIn:
      return 'upcoming';
    case ReservationStatus.CheckedOut:
      return 'past';
    case ReservationStatus.Confirmed:
      // Dates in this format sort like text.
      return checkOut >= today ? 'upcoming' : 'past';
  }
}
