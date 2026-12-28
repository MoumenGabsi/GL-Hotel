import { Millimes } from '../../../common/validation.js';

export class TypePriceDto {
  @Millimes()
  pricePerNightMillimes!: number;
}
