import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { MAX_INTEGER } from '../../../common/parse-id.pipe.js';

const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
/** Unlike IsOptional, still refuses null: no column here accepts it. */
const MayBeOmitted = () =>
  ValidateIf((_, value: unknown) => value !== undefined);

const RoomNumber = () =>
  applyDecorators(Trim(), IsString(), IsNotEmpty(), MaxLength(20));
const TypeId = () => applyDecorators(IsInt(), Min(1), Max(MAX_INTEGER));
const Capacity = () => applyDecorators(IsInt(), Min(1), Max(100));
const Description = () => applyDecorators(Trim(), IsString(), MaxLength(2000));
const Price = () => applyDecorators(IsInt(), Min(1), Max(MAX_INTEGER));
const AmenityIds = () =>
  applyDecorators(
    IsArray(),
    ArrayMaxSize(100),
    ArrayUnique(),
    IsInt({ each: true }),
    Min(1, { each: true }),
    Max(MAX_INTEGER, { each: true }),
  );

export class CreateRoomDto {
  @RoomNumber()
  number!: string;

  @TypeId()
  typeId!: number;

  @Capacity()
  capacity!: number;

  @MayBeOmitted()
  @Description()
  description?: string;

  @Price()
  pricePerNightMillimes!: number;

  @MayBeOmitted()
  @AmenityIds()
  amenityIds?: number[];
}

/** Fields left out keep their value. */
export class UpdateRoomDto {
  @MayBeOmitted()
  @RoomNumber()
  number?: string;

  @MayBeOmitted()
  @TypeId()
  typeId?: number;

  @MayBeOmitted()
  @Capacity()
  capacity?: number;

  @MayBeOmitted()
  @Description()
  description?: string;

  @MayBeOmitted()
  @Price()
  pricePerNightMillimes?: number;

  /** Replaces the whole list. */
  @MayBeOmitted()
  @AmenityIds()
  amenityIds?: number[];
}
