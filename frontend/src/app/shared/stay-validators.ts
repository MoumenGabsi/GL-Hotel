import { AbstractControl, Validators } from '@angular/forms';
import { hotelToday, nightCount } from './hotel-date';

// For the forms with an arrival, a departure and guests. The server checks the same limits.

const MAX_NIGHTS = 30;

export const arrivalValidators = [
  Validators.required,
  ({ value }: AbstractControl<string>) => (value < hotelToday() ? { past: true } : null),
];

export const ARRIVAL_ERRORS = {
  required: 'Arrival is required.',
  past: 'Arrival cannot be in the past.',
};

export const guestsValidators = [
  Validators.required,
  Validators.min(1),
  Validators.max(100),
  Validators.pattern(/^\d+$/),
];

/** On the form itself: its `stay` error is the message to show under the departure. */
export const validStay = (form: AbstractControl) => {
  const { checkIn, checkOut } = form.value as { checkIn: string; checkOut: string };
  if (!checkIn || !checkOut) return null;
  const nights = nightCount(checkIn, checkOut);
  if (nights < 1) return { stay: 'Departure must be after arrival.' };
  return nights > MAX_NIGHTS ? { stay: `A stay can last at most ${MAX_NIGHTS} nights.` } : null;
};
