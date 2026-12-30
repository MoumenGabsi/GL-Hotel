import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Invoice, METHOD_LABELS, PAYMENT_STATUSES } from '../../../core/models/reception.model';
import { ReceptionReservationsService } from '../../../core/services/reception-reservations.service';
import { formatDate, formatDateTime } from '../../../shared/hotel-date';
import { formatTnd } from '../../../shared/money';
import { serverMessage } from '../../../shared/server-message';
import {
  ButtonComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
} from '../../../shared/ui';

/** An invoice made to be printed, or saved as a PDF from the browser's print window. */
@Component({
  selector: 'app-invoice',
  imports: [ButtonComponent, LoadingComponent, NoticeComponent, PageHeaderComponent],
  styleUrls: ['../../reservations/reservation-page.scss', './invoice.component.scss'],
  templateUrl: './invoice.component.html',
})
export class InvoiceComponent {
  protected readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  protected readonly methodLabels = METHOD_LABELS;
  protected readonly paymentStatuses = PAYMENT_STATUSES;
  protected readonly formatDate = formatDate;
  protected readonly formatDateTime = formatDateTime;
  protected readonly formatTnd = formatTnd;
  protected readonly invoice = signal<Invoice | null>(null);
  protected readonly errorMessage = signal('');

  constructor() {
    inject(ReceptionReservationsService)
      .invoice(this.id)
      .subscribe({
        next: (invoice) => {
          this.invoice.set(invoice);
          if (!invoice) this.errorMessage.set('This reservation has no invoice yet.');
        },
        error: (error: HttpErrorResponse) => this.errorMessage.set(serverMessage(error)),
      });
  }

  protected print(): void {
    window.print();
  }
}
