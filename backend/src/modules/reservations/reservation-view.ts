import {
  type Reservation,
  ReservationStatus,
  type Room,
} from '../../database/entities/index.js';
import { changeDeadline } from './change-deadline.js';

const toRoomSummary = ({ id, number, type }: Room) => ({ id, number, type });

/** Whether the client can still change or cancel it. Needs its invoice, which settles the price. */
export const canChange = (
  { status, checkIn, invoice }: Reservation,
  deadlineHours: number,
): boolean =>
  status === ReservationStatus.Confirmed &&
  !invoice &&
  new Date() <= changeDeadline(checkIn, deadlineHours);

/** What the API returns to the client. Needs its nights, its invoice, and its room with the type. */
export function toReservationView(
  reservation: Reservation,
  deadlineHours: number,
) {
  const nights = [...reservation.nights].sort((a, b) =>
    a.night.localeCompare(b.night),
  );
  return {
    id: reservation.id,
    number: reservation.number,
    status: reservation.status,
    room: toRoomSummary(reservation.room),
    checkIn: reservation.checkIn,
    checkOut: reservation.checkOut,
    guests: reservation.guests,
    canChange: canChange(reservation, deadlineHours),
    changeableUntil: changeDeadline(reservation.checkIn, deadlineHours),
    nights: nights.map(({ night, basePriceMillimes, priceMillimes }) => ({
      night,
      basePriceMillimes,
      priceMillimes,
    })),
    totalMillimes: reservation.totalMillimes,
    usualTotalMillimes: nights.reduce(
      (sum, night) => sum + night.basePriceMillimes,
      0,
    ),
  };
}
