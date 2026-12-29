import { BadRequestException } from '@nestjs/common';
import { hotelToday, nightsBetween } from '../../common/hotel-date.js';

export const MAX_NIGHTS = 30;

/** Refuses the dates nobody can book. For new stays only: a current one started in the past. */
export function checkStayDates(
  checkIn: string,
  checkOut: string,
  today = hotelToday(),
): void {
  // YYYY-MM-DD dates sort like text.
  if (checkIn < today) {
    throw new BadRequestException('Arrival cannot be in the past.');
  }
  if (checkOut <= checkIn) {
    throw new BadRequestException('Departure must be after arrival.');
  }
  if (nightsBetween(checkIn, checkOut).length > MAX_NIGHTS) {
    throw new BadRequestException(
      `A stay can last at most ${MAX_NIGHTS} nights.`,
    );
  }
}
