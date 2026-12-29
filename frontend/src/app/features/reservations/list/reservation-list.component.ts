import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  Reservation,
  ReservationHistory,
  STATUS_LABELS,
} from '../../../core/models/reservation.model';
import { ReservationsService } from '../../../core/services/reservations.service';
import { formatDate } from '../../../shared/hotel-date';
import { formatTnd } from '../../../shared/money';
import { serverMessage } from '../../../shared/server-message';
import {
  BadgeComponent,
  ButtonComponent,
  EmptyStateComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  TableComponent,
} from '../../../shared/ui';

/** The client's reservations: upcoming, past and cancelled. */
@Component({
  selector: 'app-reservation-list',
  imports: [
    RouterLink,
    BadgeComponent,
    ButtonComponent,
    EmptyStateComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    TableComponent,
  ],
  styleUrls: ['../reservation-page.scss', './reservation-list.component.scss'],
  templateUrl: './reservation-list.component.html',
})
export class ReservationListComponent {
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly formatDate = formatDate;
  protected readonly formatTnd = formatTnd;
  protected readonly errorMessage = signal('');
  protected readonly groups = signal<
    { id: string; heading: string; empty: string; reservations: Reservation[] }[] | null
  >(null);

  constructor() {
    inject(ReservationsService)
      .history()
      .subscribe({
        next: (history) => this.groups.set(toGroups(history)),
        error: (error: HttpErrorResponse) => this.errorMessage.set(serverMessage(error)),
      });
  }

  protected isEmpty(): boolean {
    return !!this.groups()?.every(({ reservations }) => !reservations.length);
  }
}

const toGroups = ({ upcoming, past, cancelled }: ReservationHistory) => [
  {
    id: 'upcoming',
    heading: 'Upcoming and current',
    empty: 'No upcoming stay.',
    reservations: upcoming,
  },
  { id: 'past', heading: 'Past', empty: 'No past stay.', reservations: past },
  {
    id: 'cancelled',
    heading: 'Cancelled',
    empty: 'No cancelled reservation.',
    reservations: cancelled,
  },
];
