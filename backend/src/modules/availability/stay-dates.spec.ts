import { checkStayDates } from './stay-dates.js';

describe('checkStayDates', () => {
  const check = (checkIn: string, checkOut: string) => () =>
    checkStayDates(checkIn, checkOut, '2027-01-31');

  it.each([
    ['2027-01-31', '2027-02-01'], // tonight
    ['2027-02-01', '2027-03-03'], // 30 nights
  ])('accepts %s to %s', (checkIn, checkOut) => {
    expect(check(checkIn, checkOut)).not.toThrow();
  });

  it.each([
    ['2027-01-30', '2027-02-02', 'Arrival cannot be in the past.'],
    ['2027-02-02', '2027-02-02', 'Departure must be after arrival.'],
    ['2027-02-02', '2027-02-01', 'Departure must be after arrival.'],
    ['2027-02-01', '2027-03-04', 'A stay can last at most 30 nights.'],
  ])('refuses %s to %s', (checkIn, checkOut, message) => {
    expect(check(checkIn, checkOut)).toThrow(message);
  });
});
