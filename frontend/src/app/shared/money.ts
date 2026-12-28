import { Validators } from '@angular/forms';

// The API only knows whole millimes (1 TND = 1000); dinars are for people.

/** 90500 → "90.500 TND" */
export const formatTnd = (millimes: number): string => `${(millimes / 1000).toFixed(3)} TND`;

/** The rounding only removes the noise of decimal numbers: `tndValidators` refuses a 4th decimal. */
export const toMillimes = (dinars: number): number => Math.round(dinars * 1000);

/** For a required amount typed in dinars. The server checks the same limits. */
export const tndValidators = [
  Validators.required,
  Validators.min(0.001),
  Validators.max(2_147_483),
  Validators.pattern(/^\d+(\.\d{1,3})?$/),
];

export const TND_ERROR = 'Enter an amount above 0, with at most 3 decimals.';
