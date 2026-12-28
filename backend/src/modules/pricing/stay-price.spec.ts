import { describe, expect, it } from 'vitest';
import { nightsBetween } from '../../common/hotel-date.js';
import { DiscountType } from '../../database/entities/index.js';
import {
  type DatedDiscount,
  discountedPrice,
  priceNight,
  priceStay,
} from './stay-price.js';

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
      promotionId: null,
    });
  });
});

const percent = (discountValue: number) => ({
  discountType: DiscountType.Percentage,
  discountValue,
});
const amount = (discountValue: number) => ({
  discountType: DiscountType.Amount,
  discountValue,
});
const during = (
  id: number,
  startsOn: string,
  endsOn: string,
  discount: Omit<DatedDiscount, 'id' | 'startsOn' | 'endsOn'>,
): DatedDiscount => ({ id, startsOn, endsOn, ...discount });

describe('discountedPrice', () => {
  it.each([
    [150_000, percent(10), 135_000],
    [99_999, percent(33), 66_999], // 66 999.33
    [101, percent(50), 51], // 50.5
    [2_147_483_647, percent(1), 2_126_008_811], // 2 126 008 810.53
    [150_000, amount(20_500), 129_500],
    [1000, amount(1000), 0],
  ])('takes from %i with %j: %i', (price, discount, expected) => {
    expect(discountedPrice(price, discount)).toBe(expected);
  });
});

describe('priceNight', () => {
  const night = '2027-06-15';
  const day = (id: number, discount: ReturnType<typeof percent>) =>
    during(id, night, night, discount);
  const price = (base: number, ...promotions: DatedDiscount[]) => {
    const { priceMillimes, promotionId } = priceNight(base, night, promotions);
    return [priceMillimes, promotionId];
  };

  it('applies only the promotion with the lowest price', () => {
    const tenPercent = day(1, percent(10));
    const fifteenDinars = day(2, amount(15_000));
    expect(price(100_000, tenPercent, fifteenDinars)).toEqual([85_000, 2]);
    expect(price(200_000, tenPercent, fifteenDinars)).toEqual([180_000, 1]);
    // Same price: the first one, so the answer never changes.
    expect(price(150_000, tenPercent, fifteenDinars)).toEqual([135_000, 1]);
  });

  it('ignores a promotion that would make the room free', () => {
    expect(price(1000, day(1, amount(1000)))).toEqual([1000, null]);
    expect(price(1000, day(1, amount(5000)))).toEqual([1000, null]);
    expect(price(1, day(1, percent(99)))).toEqual([1, null]);
    expect(price(1000, day(1, amount(5000)), day(2, percent(10)))).toEqual([
      900, 2,
    ]);
  });
});

describe('priceStay with promotions', () => {
  it('discounts the first and last nights of the promotion, not the ones around', () => {
    const stay = priceStay(100_000, nightsBetween('2027-06-09', '2027-06-14'), [
      during(7, '2027-06-10', '2027-06-12', percent(20)),
    ]);
    expect(stay.nights.map((n) => [n.night, n.priceMillimes])).toEqual([
      ['2027-06-09', 100_000],
      ['2027-06-10', 80_000],
      ['2027-06-11', 80_000],
      ['2027-06-12', 80_000],
      ['2027-06-13', 100_000],
    ]);
    expect(stay.nights.map((n) => n.promotionId)).toEqual([
      null,
      7,
      7,
      7,
      null,
    ]);
    expect(stay.totalMillimes).toBe(440_000);
    expect(stay.usualTotalMillimes).toBe(500_000);
  });

  it('can change promotion in the middle of a stay', () => {
    const stay = priceStay(100_000, nightsBetween('2027-06-10', '2027-06-13'), [
      during(1, '2027-06-01', '2027-06-30', percent(10)),
      during(2, '2027-06-11', '2027-06-11', percent(30)),
    ]);
    expect(stay.nights.map((n) => n.priceMillimes)).toEqual([
      90_000, 70_000, 90_000,
    ]);
  });
});
