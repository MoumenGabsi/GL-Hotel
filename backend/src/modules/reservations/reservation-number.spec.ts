import { newReservationNumber } from './reservation-number.js';

describe('newReservationNumber', () => {
  it('is readable, and different every time', () => {
    const numbers = Array.from({ length: 1000 }, newReservationNumber);
    for (const number of numbers) {
      expect(number).toMatch(/^DL-[2-9A-HJKMNP-Z]{8}$/);
    }
    expect(new Set(numbers).size).toBe(numbers.length);
  });
});
