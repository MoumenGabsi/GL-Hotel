import {
  Body,
  Controller,
  Delete,
  FileTypeValidator,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseFilePipe,
  Patch,
  Post,
  StreamableFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { UserRole } from '../../database/entities/index.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RequireRole } from '../auth/roles.guard.js';
import { CreateRoomDto, UpdateRoomDto } from './dto/room.dto.js';
import {
  MAX_PHOTOS_PER_ROOM,
  RoomsService,
  type UploadedPhoto,
} from './rooms.service.js';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Looks at the content of the files, not at their name or declared type. */
const photosPipe = new ParseFilePipe({
  validators: [
    new FileTypeValidator({
      fileType: /^image\/(jpeg|png|webp)$/,
      overrideMimeType: true,
      errorMessage: 'Photos must be JPEG, PNG or WebP images.',
    }),
  ],
});

@Controller()
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @UseGuards(AuthGuard)
  @Get('room-types')
  async findTypes() {
    return { roomTypes: await this.rooms.findTypes() };
  }

  @UseGuards(AuthGuard)
  @Get('rooms')
  async findAll() {
    return { rooms: await this.rooms.findAll() };
  }

  @UseGuards(AuthGuard)
  @Get('rooms/:id')
  async findOne(@Param('id', ParseIdPipe) id: number) {
    return { room: await this.rooms.findOne(id) };
  }

  @RequireRole(UserRole.Admin)
  @Post('rooms')
  async create(@Body() dto: CreateRoomDto) {
    return { room: await this.rooms.create(dto) };
  }

  @RequireRole(UserRole.Admin)
  @Patch('rooms/:id')
  async update(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UpdateRoomDto,
  ) {
    return { room: await this.rooms.update(id, dto) };
  }

  @RequireRole(UserRole.Admin)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('rooms/:id')
  remove(@Param('id', ParseIdPipe) id: number) {
    return this.rooms.remove(id);
  }

  @RequireRole(UserRole.Admin)
  @UseInterceptors(
    FilesInterceptor('photos', MAX_PHOTOS_PER_ROOM, {
      limits: { fileSize: MAX_PHOTO_BYTES },
    }),
  )
  @Post('rooms/:id/photos')
  async addPhotos(
    @Param('id', ParseIdPipe) id: number,
    @UploadedFiles(photosPipe) files: UploadedPhoto[],
  ) {
    return { room: await this.rooms.addPhotos(id, files) };
  }

  @UseGuards(AuthGuard)
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'private, max-age=3600')
  @Get('rooms/:id/photos/:photoId')
  async readPhoto(
    @Param('id', ParseIdPipe) id: number,
    @Param('photoId', ParseIdPipe) photoId: number,
  ) {
    const { content, type } = await this.rooms.readPhoto(id, photoId);
    return new StreamableFile(content, { type });
  }

  @RequireRole(UserRole.Admin)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('rooms/:id/photos/:photoId')
  removePhoto(
    @Param('id', ParseIdPipe) id: number,
    @Param('photoId', ParseIdPipe) photoId: number,
  ) {
    return this.rooms.removePhoto(id, photoId);
  }
}
