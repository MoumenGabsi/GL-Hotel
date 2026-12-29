const HOUR_MS = 60 * 60 * 1000;

/**
 * Until when a stay can be changed or cancelled: a number of hours before its arrival day starts at the hotel.
 * Tunis is one hour ahead of UTC all year.
 */
export const changeDeadline = (checkIn: string, hours: number): Date =>
  new Date(Date.parse(`${checkIn}T00:00:00+01:00`) - hours * HOUR_MS);
