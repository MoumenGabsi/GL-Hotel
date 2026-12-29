import { DiscountType, type Promotion } from '../../database/entities/index.js';

/** Named after the columns of reservation_nights, where a booking freezes them. */
export interface NightPrice {
  /** YYYY-MM-DD */
  night: string;
  /** Before promotion. */
  basePriceMillimes: number;
  /** What the client pays. */
  priceMillimes: number;
  /** The promotion applied, if any. */
  promotionId: number | null;
}

export interface StayPrice {
  nights: NightPrice[];
  /** What the client pays. */
  totalMillimes: number;
  /** Without promotions. */
  usualTotalMillimes: number;
}

export type Discount = Pick<Promotion, 'discountType' | 'discountValue'>;
export type DatedDiscount = Discount &
  Pick<Promotion, 'id' | 'startsOn' | 'endsOn'>;

/** The price after a discount, to the nearest millime. It can be 0 or less: the caller must check. */
export function discountedPrice(
  basePriceMillimes: number,
  { discountType, discountValue }: Discount,
): number {
  return discountType === DiscountType.Percentage
    ? // Multiplied first, so the only division is the one being rounded.
      Math.round((basePriceMillimes * (100 - discountValue)) / 100)
    : basePriceMillimes - discountValue;
}

/**
 * Promotions do not add up: each night gets the one with the lowest price.
 * One that would make the room free is ignored.
 */
export function priceNight(
  basePriceMillimes: number,
  night: string,
  promotions: DatedDiscount[],
): NightPrice {
  let best: NightPrice = {
    night,
    basePriceMillimes,
    priceMillimes: basePriceMillimes,
    promotionId: null,
  };
  for (const promotion of promotions) {
    // YYYY-MM-DD dates sort like text.
    if (night < promotion.startsOn || night > promotion.endsOn) continue;
    const priceMillimes = discountedPrice(basePriceMillimes, promotion);
    if (priceMillimes > 0 && priceMillimes < best.priceMillimes) {
      best = { ...best, priceMillimes, promotionId: promotion.id };
    }
  }
  return best;
}

/** Whole millimes only: adding them is exact, unlike decimal dinars. */
export function priceStay(
  basePriceMillimes: number,
  nights: string[],
  promotions: DatedDiscount[] = [],
): StayPrice {
  const priced = nights.map((night) =>
    priceNight(basePriceMillimes, night, promotions),
  );
  return {
    nights: priced,
    totalMillimes: priced.reduce((sum, night) => sum + night.priceMillimes, 0),
    usualTotalMillimes: priced.reduce(
      (sum, night) => sum + night.basePriceMillimes,
      0,
    ),
  };
}
