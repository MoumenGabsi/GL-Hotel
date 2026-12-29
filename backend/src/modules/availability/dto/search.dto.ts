import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { CalendarDate } from '../../../common/validation.js';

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
}
