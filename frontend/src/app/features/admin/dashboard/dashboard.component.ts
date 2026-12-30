import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Dashboard, DashboardService, Occupancy } from '../../../core/services/dashboard.service';
import { formatDate, hotelToday } from '../../../shared/hotel-date';
import { formatTnd } from '../../../shared/money';
import { serverMessage } from '../../../shared/server-message';
import {
  ButtonComponent,
  FieldComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  fieldError,
} from '../../../shared/ui';

/** How the hotel is doing, today and over a period: this month until it is changed. */
@Component({
  selector: 'app-dashboard',
  imports: [
    ReactiveFormsModule,
    ButtonComponent,
    FieldComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
  ],
  styleUrls: ['../../reservations/reservation-page.scss', './dashboard.component.scss'],
  template: `
    <app-page-header heading="Dashboard" />
    @if (errorMessage()) {
      <app-notice>{{ errorMessage() }}</app-notice>
    }
    @if (figures(); as shown) {
      <section aria-labelledby="today-heading">
        <h2 id="today-heading">Today</h2>
        <dl>
          <div class="today">
            <dt>Occupancy</dt>
            <dd>{{ percent(shown.today) }}</dd>
            <dd class="detail">
              {{ shown.today.occupiedNights }} of {{ shown.today.availableNights }} rooms, expected
              guests included
            </dd>
          </div>
        </dl>
      </section>
    }
    <section aria-labelledby="period-heading">
      <h2 id="period-heading">Over a period</h2>
      <form novalidate [formGroup]="period" (ngSubmit)="load()">
        <app-field
          label="From"
          controlId="from"
          [error]="fieldError(period.controls.from, 'Choose the first day.')"
        >
          <input id="from" type="date" formControlName="from" />
        </app-field>
        <app-field
          label="To"
          controlId="to"
          [error]="fieldError(period.controls.to, 'Choose the last day.')"
        >
          <input id="to" type="date" formControlName="to" />
        </app-field>
        <button appButton variant="primary" [disabled]="loading()">
          {{ loading() ? 'Loading...' : 'Show' }}
        </button>
      </form>
      @if (figures(); as shown) {
        <p class="dates" role="status">
          {{ formatDate(shown.from) }} to {{ formatDate(shown.to) }}
        </p>
        <dl class="period">
          <div>
            <dt>Occupancy</dt>
            <dd>{{ percent(shown.occupancy) }}</dd>
            <dd class="detail">
              {{ shown.occupancy.occupiedNights }} of
              {{ shown.occupancy.availableNights }} available nights
            </dd>
          </div>
          <div>
            <dt>Revenue collected</dt>
            <dd>{{ formatTnd(shown.revenueMillimes) }}</dd>
            <dd class="detail">Payments received, tax included</dd>
          </div>
          <div>
            <dt>Arrivals</dt>
            <dd>{{ shown.arrivals }}</dd>
            <dd class="detail">Check-ins done</dd>
          </div>
          <div>
            <dt>Departures</dt>
            <dd>{{ shown.departures }}</dd>
            <dd class="detail">Check-outs done</dd>
          </div>
          <div>
            <dt>Cancellations</dt>
            <dd>{{ shown.cancellations }}</dd>
            <dd class="detail">By the day they were cancelled</dd>
          </div>
        </dl>
      } @else if (loading()) {
        <app-loading label="Loading the figures..." />
      }
    </section>
  `,
})
export class DashboardComponent {
  private readonly api = inject(DashboardService);

  protected readonly fieldError = fieldError;
  protected readonly formatDate = formatDate;
  protected readonly formatTnd = formatTnd;
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly figures = signal<Dashboard | null>(null);
  protected readonly period = inject(FormBuilder).nonNullable.group({
    from: [`${hotelToday().slice(0, 7)}-01`, Validators.required],
    to: [hotelToday(), Validators.required],
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.period.markAllAsTouched();
    if (this.period.invalid || this.loading()) return;
    const { from, to } = this.period.getRawValue();
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.figures(from, to).subscribe({
      next: (figures) => {
        this.loading.set(false);
        this.figures.set(figures);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.errorMessage.set(serverMessage(error));
      },
    });
  }

  protected percent({ percent }: Occupancy): string {
    return percent === null ? 'No room' : `${percent}%`;
  }
}
