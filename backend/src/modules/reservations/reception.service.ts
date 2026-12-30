import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Brackets, DataSource } from 'typeorm';
import { containing } from '../../common/like.js';
import { Reservation } from '../../database/entities/index.js';
import { toReceptionSummary, toReceptionView } from './reception-view.js';

const MAX_RESULTS = 20;

/** Every reservation, whoever it belongs to. For the staff only. */
@Injectable()
export class ReceptionService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** By part of the number, or of the customer's name, phone or e-mail. The latest arrivals first. */
  async search(text: string) {
    const like = containing(text);
    const found = await this.dataSource.manager
      .createQueryBuilder(Reservation, 'reservation')
      // Before the joins: a deleted room still shows.
      .withDeleted()
      .innerJoinAndSelect('reservation.room', 'room')
      .innerJoinAndSelect('room.type', 'type')
      .leftJoinAndSelect('reservation.user', 'user')
      .where(
        new Brackets((any) =>
          any
            .where('reservation.number ILIKE :like', { like })
            .orWhere('reservation.guestName ILIKE :like')
            .orWhere('reservation.guestPhone ILIKE :like')
            .orWhere('user.name ILIKE :like')
            .orWhere('user.phone ILIKE :like')
            .orWhere('CAST(user.email AS text) ILIKE :like'),
        ),
      )
      .orderBy('reservation.checkIn', 'DESC')
      .addOrderBy('reservation.id', 'DESC')
      .take(MAX_RESULTS)
      .getMany();
    return found.map(toReceptionSummary);
  }

  async findOne(id: number) {
    const reservation = await this.dataSource.manager.findOne(Reservation, {
      where: { id },
      relations: { nights: true, room: { type: true }, user: true },
      withDeleted: true,
    });
    if (!reservation) throw new NotFoundException('Reservation not found.');
    return toReceptionView(reservation);
  }
}
