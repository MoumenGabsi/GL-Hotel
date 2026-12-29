import { Transform, Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { MAX_INTEGER } from '../../../common/parse-id.pipe.js';
import {
  CalendarDate,
  IdList,
  MayBeOmitted,
} from '../../../common/validation.js';

/** The query string of a search. */
export class SearchDto {
  @CalendarDate()
  checkIn!: string;

  /** Departure day: its night is not part of the stay. */
  @CalendarDate()
  checkOut!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  guests!: number;

  /** Limits, both included, on what a night costs on average with the promotions of these dates. */
  @MayBeOmitted()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_INTEGER)
  minPriceMillimes?: number;

  @MayBeOmitted()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_INTEGER)
  maxPriceMillimes?: number;

  @MayBeOmitted()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  typeId?: number;

  /** Repeated in the query string, once per amenity. The room must have them all. */
  @MayBeOmitted()
  @Transform(({ value }: { value: unknown }) =>
    value === undefined ? undefined : [value].flat().map(Number),
  )
  @IdList(100)
  amenityIds?: number[];
}
