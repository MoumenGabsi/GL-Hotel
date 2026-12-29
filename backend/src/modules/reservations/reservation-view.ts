import type { Reservation, Room } from '../../database/entities/index.js';

const toRoomSummary = ({ id, number, type }: Room) => ({ id, number, type });

/** What the API returns to the client. Needs its nights, and its room with the type. */
export function toReservationView(reservation: Reservation) {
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
