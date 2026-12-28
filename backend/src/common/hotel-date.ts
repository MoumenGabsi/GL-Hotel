/** Today's calendar date at the hotel, YYYY-MM-DD, whatever the server's time zone. */
export const hotelToday = (now = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(now);
