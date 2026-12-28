import { applyDecorators } from '@nestjs/common';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { MAX_INTEGER } from '../../../common/parse-id.pipe.js';
import {
  IdList,
  MayBeOmitted,
  Millimes,
  Trim,
} from '../../../common/validation.js';

const RoomNumber = () =>
  applyDecorators(Trim(), IsString(), IsNotEmpty(), MaxLength(20));
const TypeId = () => applyDecorators(IsInt(), Min(1), Max(MAX_INTEGER));
const Capacity = () => applyDecorators(IsInt(), Min(1), Max(100));
const Description = () => applyDecorators(Trim(), IsString(), MaxLength(2000));
const AmenityIds = () => IdList(100);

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

  @Millimes()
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
  @Millimes()
  pricePerNightMillimes?: number;

  /** Replaces the whole list. */
  @MayBeOmitted()
  @AmenityIds()
  amenityIds?: number[];
}
