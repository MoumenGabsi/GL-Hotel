import { Controller, Get, Query } from '@nestjs/common';
import { UserRole } from '../../database/entities/index.js';
import { RequireRole } from '../auth/roles.guard.js';
import { DashboardService } from './dashboard.service.js';
import { PeriodDto } from './dto/period.dto.js';

@Controller('dashboard')
@RequireRole(UserRole.Admin)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  figures(@Query() period: PeriodDto) {
    return this.dashboard.figures(period);
  }
}
