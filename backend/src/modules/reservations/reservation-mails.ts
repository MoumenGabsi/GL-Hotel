import type { Mail } from '../mail/mail.service.js';
import type { toReservationView } from './reservation-view.js';

type ReservationView = ReturnType<typeof toReservationView>;

const describeStay = ({
  number,
  room,
  checkIn,
  checkOut,
  guests,
}: ReservationView) =>
  [
    `Reservation: ${number}`,
    `Room: ${room.type.name}, room ${room.number}`,
    `Arrival: ${checkIn}`,
    `Departure: ${checkOut}`,
    `Guests: ${guests}`,
  ].join('\n');

const formatTnd = (millimes: number) => `${(millimes / 1000).toFixed(3)} TND`;

export const cancellationMail = (
  { name, email }: { name: string; email: string },
  reservation: ReservationView,
): Mail => ({
  to: email,
  subject: `Your reservation ${reservation.number} is cancelled`,
  text:
    `Hello ${name},\n\nYour stay at Hotel Del Luna is cancelled, as you asked.\n\n` +
    describeStay(reservation),
});

export const confirmationMail = (
  { name, email }: { name: string; email: string },
  reservation: ReservationView,
  qrCode: Buffer,
): Mail => ({
  to: email,
  subject: `Your reservation ${reservation.number} is confirmed`,
  text:
    `Hello ${name},\n\nYour stay at Hotel Del Luna is confirmed.\n\n` +
    `${describeStay(reservation)}\nTotal: ${formatTnd(reservation.totalMillimes)}\n\n` +
    'Show the attached QR code when you arrive. It is also on the page of your reservation.',
  attachments: [
    {
      filename: `${reservation.number}.png`,
      contentType: 'image/png',
      content: qrCode,
    },
  ],
});
