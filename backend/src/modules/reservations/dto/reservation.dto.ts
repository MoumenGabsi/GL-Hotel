import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { MAX_INTEGER } from '../../../common/parse-id.pipe.js';
import { CalendarDate, Millimes } from '../../../common/validation.js';

/** A stay in one room, from a query string or a body. */
export class StayDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  roomId!: number;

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

export class ConfirmStayDto extends StayDto {
  /** The total the client agreed to. Only compared: the price is always worked out here. */
  @Millimes()
  expectedTotalMillimes!: number;
}
