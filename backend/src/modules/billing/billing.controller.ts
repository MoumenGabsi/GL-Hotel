import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { UserRole } from '../../database/entities/index.js';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { RequireRole } from '../auth/roles.guard.js';
import { BillingService } from './billing.service.js';
import { PaymentDto } from './dto/payment.dto.js';

@Controller('reception/reservations/:id')
@RequireRole(UserRole.Receptionist, UserRole.Admin)
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('invoice')
  async find(@Param('id', ParseIdPipe) id: number) {
    return { invoice: await this.billing.find(id) };
  }

  @Post('invoice')
  async issue(@Param('id', ParseIdPipe) id: number) {
    return { invoice: await this.billing.issue(id) };
  }

  @Post('payments')
  async pay(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: PaymentDto,
    @Req() { user }: AuthenticatedRequest,
  ) {
    return { invoice: await this.billing.pay(id, dto, user.id) };
  }
}
