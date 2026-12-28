import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { AvailabilityService } from './availability.service.js';
import { SearchDto } from './dto/search.dto.js';

@Controller('availability')
export class AvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}

  @UseGuards(AuthGuard)
  @Get()
  async search(@Query() search: SearchDto) {
    return { rooms: await this.availability.search(search) };
  }
}
