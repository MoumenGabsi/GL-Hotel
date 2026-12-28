import { applyDecorators } from '@nestjs/common';
import {
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { IdList, Millimes, Trim } from '../../../common/validation.js';
import { DiscountType } from '../../../database/entities/index.js';

/** A day that exists, as YYYY-MM-DD. */
const CalendarDate = () =>
  applyDecorators(Matches(/^2\d{3}-\d{2}-\d{2}$/), IsISO8601({ strict: true }));

/** The whole promotion, for creating and for replacing. */
export class PromotionDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsEnum(DiscountType)
  discountType!: DiscountType;

  /** Whole percent, or millimes off each night. The service checks that a percentage is below 100. */
  @Millimes()
  discountValue!: number;

  /** First and last discounted nights, both included. */
  @CalendarDate()
  startsOn!: string;

  @CalendarDate()
  endsOn!: string;

  @IdList(1000)
  roomIds!: number[];

  @IdList(100)
  roomTypeIds!: number[];
}
