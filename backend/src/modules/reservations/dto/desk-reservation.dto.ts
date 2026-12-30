import { applyDecorators } from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { MAX_INTEGER } from '../../../common/parse-id.pipe.js';
import {
  CalendarDate,
  MayBeOmitted,
  Millimes,
  Trim,
} from '../../../common/validation.js';
import { ReservationSource } from '../../../database/entities/index.js';

export const DESK_SOURCES = [
  ReservationSource.OnSite,
  ReservationSource.Phone,
] as const;
export type DeskSource = (typeof DESK_SOURCES)[number];

/** A stay booked at the desk, for an existing account or a guest. */
export class DeskReservationDto {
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

  /** The total the receptionist agreed to. Only compared: the price is always worked out here. */
  @Millimes()
  expectedTotalMillimes!: number;

  @IsIn(DESK_SOURCES)
  source!: DeskSource;

  /** Existing client account. Leave out when booking for a guest. */
  @MayBeOmitted()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  userId?: number;

  /** Guest name, required when no account is selected. */
  @ValidateIf((o: DeskReservationDto) => o.userId === undefined)
  @Trim()
  @IsString()
  @Length(2, 120)
  guestName?: string;

  /** Guest phone, required when no account is selected. */
  @ValidateIf((o: DeskReservationDto) => o.userId === undefined)
  @Trim()
  @IsString()
  @Length(4, 30)
  @Matches(/^[+\d][\d\s().-]{3,29}$/, {
    message: 'guestPhone must be a valid phone number.',
  })
  guestPhone?: string;
}

export class ReservationSearchDto {
  @Trim()
  @IsString()
  @Length(1, 120)
  query!: string;
}

export class ClientSearchDto {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 120)
  query?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;
}
