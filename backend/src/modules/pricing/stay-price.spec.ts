import { describe, expect, it } from 'vitest';
import { nightsBetween } from '../../common/hotel-date.js';
import { priceStay } from './stay-price.js';

describe('nightsBetween', () => {
  it('lists the nights, without the departure day', () => {
    expect(nightsBetween('2027-02-27', '2027-03-02')).toEqual([
      '2027-02-27',
      '2027-02-28',
      '2027-03-01',
    ]);
    expect(nightsBetween('2026-12-31', '2027-01-01')).toEqual(['2026-12-31']);
  });

  it.each([
    ['2027-03-02', '2027-03-02'],
    ['2027-03-02', '2027-03-01'],
    ['not a date', '2027-03-01'],
    ['2027-03-01', 'not a date'],
  ])('finds none from %s to %s', (checkIn, checkOut) => {
    expect(nightsBetween(checkIn, checkOut)).toEqual([]);
  });
});

describe('priceStay', () => {
  it('adds the nights exactly', () => {
    // 0.1 + 0.1 + 0.1 dinars is not 0.3 in decimal numbers.
    const nights = nightsBetween('2027-01-01', '2027-01-04');
    const { nights: priced, totalMillimes } = priceStay(100, nights);
    expect(totalMillimes).toBe(300);
    expect(priced[0]).toEqual({
      night: '2027-01-01',
      basePriceMillimes: 100,
      priceMillimes: 100,
    });
  });
});
