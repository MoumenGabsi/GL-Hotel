import { IsEnum } from 'class-validator';
import { Millimes } from '../../../common/validation.js';
import { PaymentMethod } from '../../../database/entities/index.js';

/** Never any card data: only how the guest paid. */
export class PaymentDto {
  @IsEnum(PaymentMethod)
  method!: PaymentMethod;

  @Millimes()
  amountMillimes!: number;

  /** What was left to pay on the screen: refused if another payment came in since. */
  @Millimes()
  expectedRemainingMillimes!: number;
}
