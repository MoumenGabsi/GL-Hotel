import { changeDeadline } from './change-deadline.js';

describe('changeDeadline', () => {
  it.each([
    ['2030-03-10', 48, '2030-03-07T23:00:00.000Z'],
    ['2030-01-01', 24, '2029-12-30T23:00:00.000Z'],
    ['2030-07-10', 0, '2030-07-09T23:00:00.000Z'],
  ])('for an arrival on %s, %i hours before', (checkIn, hours, expected) => {
    expect(changeDeadline(checkIn, hours).toISOString()).toBe(expected);
  });
});
