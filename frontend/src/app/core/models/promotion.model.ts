export type DiscountType = 'percentage' | 'amount';

interface PromotionTerms {
  name: string;
  discountType: DiscountType;
  /** Whole percent, or millimes off each night. */
  discountValue: number;
  /** First and last discounted nights, both included (YYYY-MM-DD). */
  startsOn: string;
  endsOn: string;
}

export interface Promotion extends PromotionTerms {
  id: number;
  rooms: { id: number; number: string }[];
  roomTypes: { id: number; name: string }[];
}

export interface PromotionPayload extends PromotionTerms {
  roomIds: number[];
  roomTypeIds: number[];
}
