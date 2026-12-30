import type { Invoice } from '../../database/entities/index.js';
import { customerOf } from '../reservations/reception-view.js';

export type PaymentStatus = 'unpaid' | 'partial' | 'paid';

/** Worked out from the payments every time, never stored. */
export function balance({ totalMillimes, payments }: Invoice) {
  const paidMillimes = payments.reduce(
    (sum, { amountMillimes }) => sum + amountMillimes,
    0,
  );
  const remainingMillimes = totalMillimes - paidMillimes;
  const status: PaymentStatus =
    remainingMillimes <= 0 ? 'paid' : paidMillimes > 0 ? 'partial' : 'unpaid';
  return { paidMillimes, remainingMillimes, status };
}

/** What the API returns. Needs the payments, and the reservation with its nights, room and customer. */
export function toInvoiceView(invoice: Invoice) {
  const { reservation } = invoice;
  const nights = [...reservation.nights].sort((a, b) =>
    a.night.localeCompare(b.night),
  );
  const usualTotalMillimes = nights.reduce(
    (sum, night) => sum + night.basePriceMillimes,
    0,
  );
  return {
    number: invoice.number,
    issuedAt: invoice.issuedAt,
    reservationNumber: reservation.number,
    customer: customerOf(reservation),
    room: {
      number: reservation.room.number,
      type: reservation.room.type,
    },
    checkIn: reservation.checkIn,
    checkOut: reservation.checkOut,
    guests: reservation.guests,
    nights: nights.map((night) => ({
      night: night.night,
      basePriceMillimes: night.basePriceMillimes,
      priceMillimes: night.priceMillimes,
      // Null too if the promotion was deleted since: the discount itself is kept.
      promotion: night.promotion?.name ?? null,
    })),
    usualTotalMillimes,
    discountMillimes: usualTotalMillimes - invoice.totalMillimes,
    subtotalMillimes: invoice.subtotalMillimes,
    taxPercent: invoice.taxBasisPoints / 100,
    taxMillimes: invoice.taxMillimes,
    totalMillimes: invoice.totalMillimes,
    ...balance(invoice),
    payments: [...invoice.payments]
      .sort((a, b) => a.id - b.id)
      .map(({ id, method, amountMillimes, paidAt, receivedBy }) => ({
        id,
        method,
        amountMillimes,
        paidAt,
        receivedBy: receivedBy?.name ?? null,
      })),
  };
}
