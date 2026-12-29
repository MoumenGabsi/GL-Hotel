import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Reservation, STATUS_LABELS } from '../../../core/models/reservation.model';
import { ReservationsService } from '../../../core/services/reservations.service';
import { serverMessage } from '../../../shared/server-message';
import {
  BadgeComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  PanelComponent,
} from '../../../shared/ui';
import { StaySummaryComponent } from '../stay-summary.component';

/** One reservation. A page that leads here can pass a `message` in the navigation state. */
@Component({
  selector: 'app-reservation-detail',
  imports: [
    BadgeComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    PanelComponent,
    StaySummaryComponent,
  ],
  styleUrl: '../reservation-page.scss',
  template: `
    @if (successMessage()) {
      <app-notice tone="success">{{ successMessage() }}</app-notice>
    }
    @if (errorMessage()) {
      <app-notice>{{ errorMessage() }}</app-notice>
    }
    @if (reservation(); as found) {
      <app-page-header [heading]="'Reservation ' + found.number">
        <app-badge [tone]="found.status === 'cancelled' ? 'neutral' : 'success'">{{
          statusLabels[found.status]
        }}</app-badge>
      </app-page-header>
      <app-panel>
        <app-stay-summary [stay]="found" />
      </app-panel>
    } @else if (!errorMessage()) {
      <app-loading label="Loading your reservation..." />
    }
  `,
})
export class ReservationDetailComponent {
  private readonly reservationsApi = inject(ReservationsService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  protected readonly statusLabels = STATUS_LABELS;
  protected readonly reservation = signal<Reservation | null>(null);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal(
    (inject(Location).getState() as { message?: string } | null)?.message ?? '',
  );

  constructor() {
    this.reservationsApi.get(this.id).subscribe({
      next: (reservation) => this.reservation.set(reservation),
      error: (error: HttpErrorResponse) => this.errorMessage.set(serverMessage(error)),
    });
  }
}
