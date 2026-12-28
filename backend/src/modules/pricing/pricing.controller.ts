import { Body, Controller, Param, Patch } from '@nestjs/common';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { UserRole } from '../../database/entities/index.js';
import { RequireRole } from '../auth/roles.guard.js';
import { TypePriceDto } from './dto/type-price.dto.js';
import { PricingService } from './pricing.service.js';

/** The price of a single room is changed with the room itself. */
@Controller('room-types')
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  @RequireRole(UserRole.Admin)
  @Patch(':id/price')
  async setTypePrice(
    @Param('id', ParseIdPipe) id: number,
    @Body() { pricePerNightMillimes }: TypePriceDto,
  ) {
    return {
      updatedRooms: await this.pricing.setTypePrice(id, pricePerNightMillimes),
    };
  }
}
