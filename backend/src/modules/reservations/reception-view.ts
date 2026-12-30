import type { Reservation } from '../../database/entities/index.js';

/** The account of the client, or the name and phone taken at the desk. */
export const customerOf = ({ user, guestName, guestPhone }: Reservation) =>
  user
    ? { name: user.name, phone: user.phone, email: user.email }
    : { name: guestName!, phone: guestPhone, email: null };

/** What the staff see in a list. Needs its room with the type, and its user. */
export const toReceptionSummary = (reservation: Reservation) => ({
  id: reservation.id,
  number: reservation.number,
  status: reservation.status,
  source: reservation.source,
  customer: customerOf(reservation),
  room: {
    id: reservation.room.id,
    number: reservation.room.number,
    type: reservation.room.type,
  },
  checkIn: reservation.checkIn,
  checkOut: reservation.checkOut,
  guests: reservation.guests,
  totalMillimes: reservation.totalMillimes,
});

/** The same with its nights, which it needs too. */
export function toReceptionView(reservation: Reservation) {
  const nights = [...reservation.nights].sort((a, b) =>
    a.night.localeCompare(b.night),
  );
  return {
    ...toReceptionSummary(reservation),
    nights: nights.map(({ night, basePriceMillimes, priceMillimes }) => ({
      night,
      basePriceMillimes,
      priceMillimes,
    })),
    usualTotalMillimes: nights.reduce(
      (sum, night) => sum + night.basePriceMillimes,
      0,
    ),
    checkedInAt: reservation.checkedInAt,
    checkedOutAt: reservation.checkedOutAt,
  };
}
