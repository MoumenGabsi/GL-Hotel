/** Today's calendar date at the hotel, YYYY-MM-DD, wherever the browser is. */
export const hotelToday = (now = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(now);

const readable = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

/** 2027-06-05 → "5 Jun 2027" */
export const formatDate = (date: string): string => readable.format(new Date(`${date}T00:00:00Z`));

const readableTime = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Tunis',
});

/** A moment, in the hotel's time: "5 Jun 2027, 14:30" */
export const formatDateTime = (moment: string): string => readableTime.format(new Date(moment));

const DAY_MS = 24 * 60 * 60 * 1000;

// In UTC, where every day lasts 24 hours.
const utc = (date: string): number => Date.parse(`${date}T00:00:00Z`);

export const addDays = (date: string, days: number): string =>
  new Date(utc(date) + days * DAY_MS).toISOString().slice(0, 10);

/** Nights between two days; 0 or less when they are in the wrong order. */
export const nightCount = (checkIn: string, checkOut: string): number =>
  (utc(checkOut) - utc(checkIn)) / DAY_MS;
