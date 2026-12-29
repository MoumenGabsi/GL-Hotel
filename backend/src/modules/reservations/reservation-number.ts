import { randomInt } from 'node:crypto';

// Without 0, O, 1, I and L, easily mixed up on the phone.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const LENGTH = 8;

/** Such as DL-7K3MQ9XA. Random, so it does not tell how many bookings the hotel gets. */
export const newReservationNumber = (): string =>
  `DL-${Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')}`;
