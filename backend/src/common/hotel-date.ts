/** Today's calendar date at the hotel, YYYY-MM-DD, whatever the server's time zone. */
export const hotelToday = (now = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(now);

/** Every night of a stay, from YYYY-MM-DD dates. None if the dates are wrong or in the wrong order. */
export function nightsBetween(checkIn: string, checkOut: string): string[] {
  const nights: string[] = [];
  // In UTC, where every day lasts 24 hours.
  const day = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  while (day < end) {
    nights.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return nights;
}
