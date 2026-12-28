import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { UserRole } from '../../database/entities/index.js';
import { RequireRole } from '../auth/roles.guard.js';
import { PromotionDto } from './dto/promotion.dto.js';
import { PromotionsService } from './promotions.service.js';

/** Clients see the resulting prices with the rooms. */
@Controller('promotions')
export class PromotionsController {
  constructor(private readonly promotions: PromotionsService) {}

  @RequireRole(UserRole.Admin)
  @Get()
  async findAll() {
    return { promotions: await this.promotions.findAll() };
  }

  @RequireRole(UserRole.Admin)
  @Get(':id')
  async findOne(@Param('id', ParseIdPipe) id: number) {
    return { promotion: await this.promotions.findOne(id) };
  }

  @RequireRole(UserRole.Admin)
  @Post()
  async create(@Body() dto: PromotionDto) {
    return { promotion: await this.promotions.create(dto) };
  }

  /** Replaces everything: the fields are only valid together. */
  @RequireRole(UserRole.Admin)
  @Put(':id')
  async replace(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: PromotionDto,
  ) {
    return { promotion: await this.promotions.replace(id, dto) };
  }

  @RequireRole(UserRole.Admin)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  remove(@Param('id', ParseIdPipe) id: number) {
    return this.promotions.remove(id);
  }
}
