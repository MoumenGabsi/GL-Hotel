import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { UserRole } from '../../database/entities/index.js';
import { type AuthenticatedRequest } from '../auth/auth.guard.js';
import { RequireRole } from '../auth/roles.guard.js';
import { CreateStaffDto } from './dto/create-staff.dto.js';
import { StaffStatusDto } from './dto/staff-status.dto.js';
import { StaffService } from './staff.service.js';

/** Everything here is reserved to administrators; roles are managed in GH-5. */
@Controller('staff')
@RequireRole(UserRole.Admin)
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  list() {
    return this.staff.list();
  }

  @Post()
  create(@Body() dto: CreateStaffDto) {
    return this.staff.create(dto);
  }

  @HttpCode(HttpStatus.OK)
  @Patch(':id/status')
  setStatus(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: StaffStatusDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.staff.setStatus(id, dto.isActive, req.user.id);
  }
}
