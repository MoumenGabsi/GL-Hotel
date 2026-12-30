import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DayStay, PAYMENT_STATUSES } from '../../../core/models/reception.model';
import { STATUS_LABELS } from '../../../core/models/reservation.model';
import { ReceptionReservationsService } from '../../../core/services/reception-reservations.service';
import { formatDate } from '../../../shared/hotel-date';
import { serverMessage } from '../../../shared/server-message';
import {
  BadgeComponent,
  ButtonComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  TableComponent,
} from '../../../shared/ui';

/** Who arrives and who leaves today. */
@Component({
  selector: 'app-today',
  imports: [
    RouterLink,
    BadgeComponent,
    ButtonComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    TableComponent,
  ],
  styleUrls: [
    '../../reservations/reservation-page.scss',
    '../../reservations/list/reservation-list.component.scss',
  ],
  templateUrl: './today.component.html',
})
export class TodayComponent {
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly paymentStatuses = PAYMENT_STATUSES;
  protected readonly formatDate = formatDate;
  protected readonly errorMessage = signal('');
  protected readonly day = signal<{
    date: string;
    groups: { id: 'arrivals' | 'departures'; heading: string; empty: string; stays: DayStay[] }[];
  } | null>(null);

  constructor() {
    inject(ReceptionReservationsService)
      .today()
      .subscribe({
        next: ({ date, arrivals, departures }) =>
          this.day.set({
            date,
            groups: [
              { id: 'arrivals', heading: 'Arrivals', empty: 'No arrival today.', stays: arrivals },
              {
                id: 'departures',
                heading: 'Departures',
                empty: 'No departure today.',
                stays: departures,
              },
            ],
          }),
        error: (error: HttpErrorResponse) => this.errorMessage.set(serverMessage(error)),
      });
  }

  /** Still to do today: the check-in of an arrival, the check-out of a departure. */
  protected waiting(group: 'arrivals' | 'departures', { status }: DayStay): boolean {
    return status === (group === 'arrivals' ? 'confirmed' : 'checked_in');
  }
}
