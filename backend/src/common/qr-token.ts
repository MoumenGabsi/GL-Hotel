import { randomBytes } from 'node:crypto';

/** 256 random bits: nobody can guess the check-in code of a reservation. */
export const newQrToken = (): string => randomBytes(32).toString('base64url');
