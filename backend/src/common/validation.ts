import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsISO8601,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { MAX_INTEGER } from './parse-id.pipe.js';

// Rules shared by the bodies of several requests.

export const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** Unlike IsOptional, still refuses null: no column here accepts it. */
export const MayBeOmitted = () =>
  ValidateIf((_, value: unknown) => value !== undefined);

/** An amount in millimes (1 TND = 1000), always a whole number above 0. */
export const Millimes = () =>
  applyDecorators(IsInt(), Min(1), Max(MAX_INTEGER));

export const IdList = (maxSize: number) =>
  applyDecorators(
    IsArray(),
    ArrayMaxSize(maxSize),
    ArrayUnique(),
    IsInt({ each: true }),
    Min(1, { each: true }),
    Max(MAX_INTEGER, { each: true }),
  );

/** A day that exists, as YYYY-MM-DD. */
export const CalendarDate = () =>
  applyDecorators(Matches(/^2\d{3}-\d{2}-\d{2}$/), IsISO8601({ strict: true }));
