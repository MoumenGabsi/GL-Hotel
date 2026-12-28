import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { UserRole } from '../../database/entities/index.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RequireRole } from '../auth/roles.guard.js';
import { AmenitiesService } from './amenities.service.js';
import { AmenityDto } from './dto/amenity.dto.js';

@Controller('amenities')
export class AmenitiesController {
  constructor(private readonly amenities: AmenitiesService) {}

  @UseGuards(AuthGuard)
  @Get()
  async findAll() {
    return { amenities: await this.amenities.findAll() };
  }

  @RequireRole(UserRole.Admin)
  @Post()
  async create(@Body() dto: AmenityDto) {
    return { amenity: await this.amenities.create(dto) };
  }

  @RequireRole(UserRole.Admin)
  @Patch(':id')
  async rename(@Param('id', ParseIdPipe) id: number, @Body() dto: AmenityDto) {
    return { amenity: await this.amenities.rename(id, dto) };
  }

  @RequireRole(UserRole.Admin)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  remove(@Param('id', ParseIdPipe) id: number) {
    return this.amenities.remove(id);
  }
}
