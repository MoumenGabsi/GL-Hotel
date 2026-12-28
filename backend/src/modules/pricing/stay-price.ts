/** Named after the columns of reservation_nights, where a booking freezes them. */
export interface NightPrice {
  /** YYYY-MM-DD */
  night: string;
  basePriceMillimes: number;
  priceMillimes: number;
}

export interface StayPrice {
  nights: NightPrice[];
  totalMillimes: number;
}

/** Whole millimes only: adding them is exact, unlike decimal dinars. */
export function priceStay(
  basePriceMillimes: number,
  nights: string[],
): StayPrice {
  const priced = nights.map((night) => ({
    night,
    basePriceMillimes,
    priceMillimes: basePriceMillimes,
  }));
  return {
    nights: priced,
    totalMillimes: priced.reduce((sum, night) => sum + night.priceMillimes, 0),
  };
}
