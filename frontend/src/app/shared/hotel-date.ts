/** Today's calendar date at the hotel, YYYY-MM-DD, wherever the browser is. */
export const hotelToday = (now = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(now);

const readable = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

/** 2027-06-05 → "5 Jun 2027" */
export const formatDate = (date: string): string => readable.format(new Date(`${date}T00:00:00Z`));
