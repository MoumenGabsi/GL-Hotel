import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, forkJoin } from 'rxjs';
import {
  Invoice,
  METHOD_LABELS,
  PAYMENT_STATUSES,
  PaymentMethod,
  ReceptionReservation,
  SOURCE_LABELS,
} from '../../../core/models/reception.model';
import { STATUS_LABELS } from '../../../core/models/reservation.model';
import { ReceptionReservationsService } from '../../../core/services/reception-reservations.service';
import { ConfirmDialogComponent } from '../../../shared/confirm-dialog/confirm-dialog.component';
import { formatDate, formatDateTime, hotelToday } from '../../../shared/hotel-date';
import { TND_ERROR, formatTnd, tndValidators, toMillimes } from '../../../shared/money';
import { serverMessage } from '../../../shared/server-message';
import {
  BadgeComponent,
  ButtonComponent,
  FieldComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  PanelComponent,
  TableComponent,
  fieldError,
} from '../../../shared/ui';
import { StaySummaryComponent } from '../../reservations/stay-summary.component';

const QUESTIONS = {
  invoice: {
    heading: 'Create the invoice?',
    message:
      'Its amounts are final, and the client can no longer change or cancel this stay online.',
    label: 'Create invoice',
  },
  checkIn: {
    heading: 'Check this guest in?',
    message: 'The room becomes occupied.',
    label: 'Check in',
  },
  checkOut: {
    heading: 'Check this guest out?',
    message: 'The stay ends and the room waits to be cleaned.',
    label: 'Check out',
  },
};

/** One reservation for the staff: the customer, the stay, its invoice and its payments. */
@Component({
  selector: 'app-reception-reservation',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ConfirmDialogComponent,
    BadgeComponent,
    ButtonComponent,
    FieldComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    PanelComponent,
    StaySummaryComponent,
    TableComponent,
  ],
  styleUrls: ['../../reservations/reservation-page.scss', '../reception-page.scss'],
  templateUrl: './reception-reservation.component.html',
})
export class ReceptionReservationComponent {
  private readonly api = inject(ReceptionReservationsService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  protected readonly statusLabels = STATUS_LABELS;
  protected readonly sourceLabels = SOURCE_LABELS;
  protected readonly methodLabels = METHOD_LABELS;
  protected readonly paymentStatuses = PAYMENT_STATUSES;
  protected readonly amountError = TND_ERROR;
  protected readonly fieldError = fieldError;
  protected readonly formatDateTime = formatDateTime;
  protected readonly formatTnd = formatTnd;

  protected readonly reservation = signal<ReceptionReservation | null>(null);
  /** Null until it is issued. */
  protected readonly invoice = signal<Invoice | null>(null);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly saving = signal(false);
  /** What the receptionist is being asked to confirm: none of it can be undone. */
  protected readonly asking = signal<(typeof QUESTIONS)[keyof typeof QUESTIONS] | null>(null);
  protected readonly questions = QUESTIONS;
  protected readonly formatDate = formatDate;
  private readonly today = hotelToday();

  protected readonly payment = inject(FormBuilder).group({
    method: ['' as PaymentMethod | '', Validators.required],
    amount: [null as number | null, tndValidators],
  });

  constructor() {
    this.load();
  }

  protected confirm(): void {
    switch (this.asking()) {
      case QUESTIONS.invoice:
        return this.save(this.api.issueInvoice(this.id), (invoice) => {
          this.showInvoice(invoice);
          return 'The invoice is created.';
        });
      case QUESTIONS.checkIn:
        return this.save(this.api.checkIn(this.id), (reservation) => {
          this.reservation.set(reservation);
          return `Check-in done. Room ${reservation.room.number} is now occupied.`;
        });
      case QUESTIONS.checkOut:
        return this.save(this.api.checkOut(this.id), (reservation) => {
          this.reservation.set(reservation);
          return `Check-out done. Room ${reservation.room.number} is waiting to be cleaned.`;
        });
    }
  }

  /** The server decides; this only avoids offering what it would refuse. */
  protected canCheckIn({ checkIn, checkOut }: ReceptionReservation): boolean {
    return checkIn <= this.today && this.today <= checkOut;
  }

  protected isEarly({ checkIn }: ReceptionReservation): boolean {
    return this.today < checkIn;
  }

  protected pay(): void {
    this.payment.markAllAsTouched();
    const invoice = this.invoice();
    if (this.payment.invalid || !invoice) return;
    const { method, amount } = this.payment.getRawValue();
    const amountMillimes = toMillimes(amount!);
    this.save(
      this.api.pay(this.id, {
        method: method as PaymentMethod,
        amountMillimes,
        expectedRemainingMillimes: invoice.remainingMillimes,
      }),
      (paid) => {
        this.showInvoice(paid);
        return `Payment of ${formatTnd(amountMillimes)} recorded.`;
      },
    );
  }

  /** `show` puts the answer on the page and says what was done. */
  private save<T>(request: Observable<T>, show: (answer: T) => string): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    request.subscribe({
      next: (answer) => {
        this.done();
        this.successMessage.set(show(answer));
      },
      error: (error: HttpErrorResponse) => {
        this.done();
        this.errorMessage.set(serverMessage(error));
        // Somebody else changed it: show how it is now.
        if (error.status === 409) this.load();
      },
    });
  }

  private done(): void {
    this.saving.set(false);
    this.asking.set(null);
  }

  private load(): void {
    forkJoin([this.api.get(this.id), this.api.invoice(this.id)]).subscribe({
      next: ([reservation, invoice]) => {
        this.reservation.set(reservation);
        this.showInvoice(invoice);
      },
      error: (error: HttpErrorResponse) => this.errorMessage.set(serverMessage(error)),
    });
  }

  /** The method is chosen again for each payment; the amount starts at all that is left. */
  private showInvoice(invoice: Invoice | null): void {
    this.invoice.set(invoice);
    this.payment.reset({
      method: '',
      amount: invoice ? invoice.remainingMillimes / 1000 : null,
    });
  }
}
