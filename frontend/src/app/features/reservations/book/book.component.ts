import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Quote, Stay } from '../../../core/models/reservation.model';
import { ReservationsService } from '../../../core/services/reservations.service';
import { formatDateTime } from '../../../shared/hotel-date';
import { serverMessage } from '../../../shared/server-message';
import {
  ButtonComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  PanelComponent,
} from '../../../shared/ui';
import { StaySummaryComponent } from '../stay-summary.component';

/** The last look at a stay before booking it. The room is in the path, the rest in the query string. */
@Component({
  selector: 'app-book',
  imports: [
    RouterLink,
    ButtonComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    PanelComponent,
    StaySummaryComponent,
  ],
  styleUrl: '../reservation-page.scss',
  template: `
    <app-page-header heading="Review your stay" summary="Nothing is booked until you confirm." />
    @if (errorMessage()) {
      <app-notice>{{ errorMessage() }}</app-notice>
    }
    @if (quote(); as stay) {
      <app-panel>
        <app-stay-summary [stay]="stay" />
        <p class="terms">{{ terms(stay) }}</p>
        <div class="page-actions">
          <button
            appButton
            variant="primary"
            type="button"
            class="confirm"
            [disabled]="booking()"
            (click)="confirm(stay)"
          >
            {{ booking() ? 'Booking...' : 'Confirm reservation' }}
          </button>
          <a appButton routerLink="/rooms" [queryParams]="search">Back to the rooms</a>
        </div>
      </app-panel>
    } @else if (loading()) {
      <app-loading label="Checking the room..." />
    } @else {
      <a appButton routerLink="/rooms" [queryParams]="search">Back to the rooms</a>
    }
  `,
})
export class BookComponent {
  private readonly reservationsApi = inject(ReservationsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute).snapshot;

  protected readonly search = {
    checkIn: this.route.queryParamMap.get('checkIn') ?? '',
    checkOut: this.route.queryParamMap.get('checkOut') ?? '',
    guests: Number(this.route.queryParamMap.get('guests')),
  };
  private readonly stay: Stay = {
    roomId: Number(this.route.paramMap.get('roomId')),
    ...this.search,
  };
  protected readonly quote = signal<Quote | null>(null);
  protected readonly loading = signal(false);
  protected readonly booking = signal(false);
  protected readonly errorMessage = signal('');

  constructor() {
    this.load();
  }

  protected terms({ changeableUntil }: Quote): string {
    return new Date(changeableUntil) > new Date()
      ? `You can change or cancel until ${formatDateTime(changeableUntil)}.`
      : 'This stay is too soon to be changed or cancelled once booked.';
  }

  protected confirm({ totalMillimes }: Quote): void {
    if (this.booking()) return;
    this.booking.set(true);
    this.errorMessage.set('');
    this.reservationsApi.book(this.stay, totalMillimes).subscribe({
      next: ({ id }) =>
        // Replaced, so going back does not offer to book the same stay again.
        void this.router.navigate(['/reservations', id], {
          replaceUrl: true,
          state: { message: 'Your reservation is confirmed.' },
        }),
      error: (error: HttpErrorResponse) => {
        this.booking.set(false);
        this.errorMessage.set(serverMessage(error));
        // The price changed, or somebody took the room.
        if (error.status === 409) this.load();
      },
    });
  }

  private load(): void {
    this.quote.set(null);
    this.loading.set(true);
    this.reservationsApi.quote(this.stay).subscribe({
      next: (quote) => {
        this.loading.set(false);
        this.quote.set(quote);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.errorMessage.set(serverMessage(error));
      },
    });
  }
}
