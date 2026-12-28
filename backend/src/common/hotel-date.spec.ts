import { hotelToday } from './hotel-date.js';

describe('hotelToday', () => {
  it('gives the date in Tunis, one hour ahead of UTC', () => {
    expect(hotelToday(new Date('2030-01-31T22:59:00Z'))).toBe('2030-01-31');
    expect(hotelToday(new Date('2030-01-31T23:00:00Z'))).toBe('2030-02-01');
  });
});
