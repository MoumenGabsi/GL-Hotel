import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Reservation, STATUS_LABELS } from '../../../core/models/reservation.model';
import { ReservationsService } from '../../../core/services/reservations.service';
import { ConfirmDialogComponent } from '../../../shared/confirm-dialog/confirm-dialog.component';
import { formatDateTime } from '../../../shared/hotel-date';
import { serverMessage } from '../../../shared/server-message';
import {
  BadgeComponent,
  ButtonComponent,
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
    RouterLink,
    ConfirmDialogComponent,
    BadgeComponent,
    ButtonComponent,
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
      <app-page-header
        [heading]="'Reservation ' + found.number"
        backLink="/reservations"
        backLabel="My reservations"
      >
        <app-badge [tone]="found.status === 'cancelled' ? 'neutral' : 'success'">{{
          statusLabels[found.status]
        }}</app-badge>
      </app-page-header>
      <app-panel>
        <app-stay-summary [stay]="found" />
        @if (found.status === 'confirmed') {
          <figure>
            <img
              class="qr"
              width="200"
              height="200"
              [src]="'/api/reservations/' + found.id + '/qr-code'"
              [alt]="'QR code of reservation ' + found.number"
            />
            <figcaption>Show this code at the reception when you arrive.</figcaption>
          </figure>
        }
        @if (found.canChange) {
          <p class="terms">
            You can change or cancel until {{ formatDateTime(found.changeableUntil) }}.
          </p>
          <div class="page-actions">
            <a appButton [routerLink]="['/reservations', found.id, 'edit']">Change reservation</a>
            <button appButton variant="danger" type="button" class="cancel" (click)="askToCancel()">
              Cancel reservation
            </button>
          </div>
        } @else if (found.status === 'confirmed') {
          <p class="terms">This reservation can no longer be changed or cancelled.</p>
        }
      </app-panel>
      @if (cancelling()) {
        <app-confirm-dialog
          heading="Cancel this reservation?"
          message="The room will be offered to other guests. This cannot be undone."
          confirmLabel="Cancel reservation"
          busyLabel="Cancelling..."
          dismissLabel="Keep it"
          [busy]="saving()"
          [error]="cancelError()"
          (confirmed)="cancel()"
          (cancelled)="cancelling.set(false)"
        />
      }
    } @else if (!errorMessage()) {
      <app-loading label="Loading your reservation..." />
    }
  `,
})
export class ReservationDetailComponent {
  private readonly reservationsApi = inject(ReservationsService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  protected readonly statusLabels = STATUS_LABELS;
  protected readonly formatDateTime = formatDateTime;
  /** Whether the client is being asked to confirm. */
  protected readonly cancelling = signal(false);
  protected readonly saving = signal(false);
  protected readonly cancelError = signal('');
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

  protected askToCancel(): void {
    this.successMessage.set('');
    this.cancelError.set('');
    this.cancelling.set(true);
  }

  protected cancel(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.cancelError.set('');
    this.reservationsApi.cancel(this.id).subscribe({
      next: (reservation) => {
        this.saving.set(false);
        this.cancelling.set(false);
        this.reservation.set(reservation);
        this.successMessage.set('Your reservation is cancelled.');
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.cancelError.set(serverMessage(error));
      },
    });
  }
}
