import { CalendarDate } from '../../../common/validation.js';

/** Both days included. */
export class PeriodDto {
  @CalendarDate()
  from!: string;

  @CalendarDate()
  to!: string;
}
