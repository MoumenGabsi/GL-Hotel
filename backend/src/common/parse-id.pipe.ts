import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

/** Largest value of a PostgreSQL `integer`. */
export const MAX_INTEGER = 2_147_483_647;

/** An id from the URL. Refuses what the database could not even compare. */
@Injectable()
export class ParseIdPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    const id = Number(value);
    if (!/^\d+$/.test(value) || id < 1 || id > MAX_INTEGER) {
      throw new BadRequestException('Invalid id.');
    }
    return id;
  }
}
