import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { hotelToday, nightsBetween } from '../../common/hotel-date.js';
import type { PeriodDto } from './dto/period.dto.js';

/** A leap year. */
const MAX_DAYS = 366;

/** The day of a moment at the hotel. */
const localDay = (column: string) =>
  `(${column} AT TIME ZONE 'Africa/Tunis')::date`;

// A night counts as occupied when the guest came, or is still expected: not when cancelled, nor
// when nobody ever arrived. A room is available from the day it is added until it is deleted.
const OCCUPANCY = `
  WITH nights AS (
    SELECT day::date AS night
    FROM generate_series($1::timestamp, $2::timestamp, '1 day') AS day
  ), taken AS (
    SELECT r.room_id, n.night
    FROM reservation_nights n
    JOIN reservations r ON r.id = n.reservation_id
    WHERE n.night BETWEEN $1::date AND $2::date
      AND (r.status IN ('checked_in', 'checked_out')
        OR (r.status = 'confirmed' AND r.check_out >= $3::date))
  )
  SELECT count(taken.room_id)::int AS "occupiedNights", count(*)::int AS "availableNights"
  FROM nights
  CROSS JOIN rooms
  LEFT JOIN taken ON taken.room_id = rooms.id AND taken.night = nights.night
  WHERE taken.room_id IS NOT NULL
    OR (${localDay('rooms.created_at')} <= nights.night
      AND (rooms.deleted_at IS NULL OR ${localDay('rooms.deleted_at')} > nights.night))`;

const count = (column: string) => `
  (SELECT count(*)::int FROM reservations
   WHERE ${localDay(column)} BETWEEN $1::date AND $2::date)`;

const ACTIVITY = `
  SELECT
    (SELECT coalesce(sum(amount_millimes), 0) FROM payments
     WHERE ${localDay('paid_at')} BETWEEN $1::date AND $2::date) AS revenue,
    ${count('checked_in_at')} AS arrivals,
    ${count('checked_out_at')} AS departures,
    ${count('cancelled_at')} AS cancellations`;

interface Nights {
  occupiedNights: number;
  availableNights: number;
}

@Injectable()
export class DashboardService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async figures({ from, to }: PeriodDto) {
    if (from > to) {
      throw new BadRequestException('The period must end after it starts.');
    }
    if (nightsBetween(from, to).length >= MAX_DAYS) {
      throw new BadRequestException(
        `The period cannot be longer than ${MAX_DAYS} days.`,
      );
    }
    const today = hotelToday();
    const [occupancyToday, occupancy, activity] = await Promise.all([
      this.occupancy(today, today, today),
      this.occupancy(from, to, today),
      this.activity(from, to),
    ]);
    return { today: occupancyToday, from, to, occupancy, ...activity };
  }

  private async occupancy(from: string, to: string, today: string) {
    const [nights] = await this.dataSource.query<Nights[]>(OCCUPANCY, [
      from,
      to,
      today,
    ]);
    return {
      ...nights,
      /** One decimal. Null when there was no room at all. */
      percent: nights.availableNights
        ? Math.round((nights.occupiedNights / nights.availableNights) * 1000) /
          10
        : null,
    };
  }

  private async activity(from: string, to: string) {
    const [{ revenue, ...counts }] = await this.dataSource.query<
      {
        revenue: string;
        arrivals: number;
        departures: number;
        cancellations: number;
      }[]
    >(ACTIVITY, [from, to]);
    // PostgreSQL sums are too large for a plain integer, so they arrive as text.
    return { revenueMillimes: Number(revenue), ...counts };
  }
}
