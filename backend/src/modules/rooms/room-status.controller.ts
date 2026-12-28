import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { UserRole } from '../../database/entities/index.js';
import { RequireRole } from '../auth/roles.guard.js';
import { RoomStatusService } from './room-status.service.js';

/** For the staff only: clients never see the status of a room. */
@RequireRole(UserRole.Receptionist, UserRole.Admin)
@Controller('room-statuses')
export class RoomStatusController {
  constructor(private readonly statuses: RoomStatusService) {}

  @Get()
  async findAll() {
    return { rooms: await this.statuses.findAll() };
  }

  @HttpCode(HttpStatus.OK)
  @Post(':roomId/clean')
  async markClean(@Param('roomId', ParseIdPipe) roomId: number) {
    return { room: await this.statuses.markClean(roomId) };
  }

  @HttpCode(HttpStatus.OK)
  @Post(':roomId/to-clean')
  async markToClean(@Param('roomId', ParseIdPipe) roomId: number) {
    return { room: await this.statuses.markToClean(roomId) };
  }
}
