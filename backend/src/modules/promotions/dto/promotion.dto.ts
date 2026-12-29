import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import {
  CalendarDate,
  IdList,
  Millimes,
  Trim,
} from '../../../common/validation.js';
import { DiscountType } from '../../../database/entities/index.js';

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
