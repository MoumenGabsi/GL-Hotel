import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, catchError, switchMap } from 'rxjs';
import { ReceptionSummary } from '../../../core/models/reception.model';
import { STATUS_LABELS } from '../../../core/models/reservation.model';
import { ReceptionReservationsService } from '../../../core/services/reception-reservations.service';
import { formatDate } from '../../../shared/hotel-date';
import { serverMessage } from '../../../shared/server-message';
import {
  BadgeComponent,
  ButtonComponent,
  EmptyStateComponent,
  FieldComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  TableComponent,
} from '../../../shared/ui';

/** Finds any reservation. The search is in the address, so going back to the page keeps it. */
@Component({
  selector: 'app-reception-list',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    BadgeComponent,
    ButtonComponent,
    EmptyStateComponent,
    FieldComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    TableComponent,
  ],
  styleUrls: ['../../reservations/reservation-page.scss', '../reception-page.scss'],
  template: `
    <app-page-header heading="Reservations" summary="Find a stay to bill it or see its details" />
    <form class="search" role="search" (submit)="$event.preventDefault(); search()">
      <app-field
        label="Find a reservation"
        controlId="query"
        hint="Its number, or the customer's name, phone or e-mail"
      >
        <input id="query" type="search" maxlength="120" [formControl]="query" />
      </app-field>
      <button appButton variant="primary">Search</button>
    </form>
    @if (errorMessage()) {
      <app-notice>{{ errorMessage() }}</app-notice>
    } @else if (loading()) {
      <app-loading label="Searching..." />
    } @else if (reservations(); as found) {
      @if (found.length) {
        <app-table>
          <table>
            <thead>
              <tr>
                <th scope="col">Number</th>
                <th scope="col">Customer</th>
                <th scope="col">Dates</th>
                <th scope="col">Room</th>
                <th scope="col">Status</th>
                <th scope="col" class="numeric">Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (reservation of found; track reservation.id) {
                <tr>
                  <td class="name">{{ reservation.number }}</td>
                  <td data-label="Customer">{{ reservation.customer.name }}</td>
                  <td data-label="Dates">
                    {{ formatDate(reservation.checkIn) }} to {{ formatDate(reservation.checkOut) }}
                  </td>
                  <td data-label="Room">{{ reservation.room.number }}</td>
                  <td data-label="Status">
                    <app-badge
                      [tone]="reservation.status === 'cancelled' ? 'neutral' : 'success'"
                      >{{ statusLabels[reservation.status] }}</app-badge
                    >
                  </td>
                  <td class="actions">
                    <a
                      appButton
                      [small]="true"
                      [routerLink]="['/reception/reservations', reservation.id]"
                      [attr.aria-label]="'Open reservation ' + reservation.number"
                      >Open</a
                    >
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </app-table>
        @if (found.length === 20) {
          <p class="terms">Only the 20 latest are shown. Add details to narrow the search.</p>
        }
      } @else {
        <app-empty-state
          role="status"
          heading="No reservation matches."
          message="Check the spelling, or try the phone number."
        />
      }
    }
  `,
})
export class ReceptionListComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ReceptionReservationsService);

  protected readonly statusLabels = STATUS_LABELS;
  protected readonly formatDate = formatDate;
  protected readonly query = new FormControl('', { nonNullable: true });
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  /** Null until something is searched. */
  protected readonly reservations = signal<ReceptionSummary[] | null>(null);

  constructor() {
    this.route.queryParamMap
      .pipe(
        switchMap((params) => {
          const query = params.get('query') ?? '';
          this.query.setValue(query);
          this.reservations.set(null);
          this.errorMessage.set('');
          this.loading.set(!!query);
          if (!query) return EMPTY;
          return this.api.search(query).pipe(
            catchError((error: HttpErrorResponse) => {
              this.loading.set(false);
              this.errorMessage.set(serverMessage(error));
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((reservations) => {
        this.loading.set(false);
        this.reservations.set(reservations);
      });
  }

  protected search(): void {
    const query = this.query.value.trim() || null;
    // A hand-held scanner types the link of the QR code.
    const token = query?.match(/\/reception\/scan\/([\w-]+)$/)?.[1];
    if (token) {
      void this.router.navigate(['/reception/scan', token]);
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { query },
      // Searching the same text again refreshes the list.
      onSameUrlNavigation: 'reload',
    });
  }
}
