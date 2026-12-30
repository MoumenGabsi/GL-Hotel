import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ReceptionReservationsService } from '../../../core/services/reception-reservations.service';
import { serverMessage } from '../../../shared/server-message';
import { LoadingComponent, NoticeComponent, PageHeaderComponent } from '../../../shared/ui';

/** Where the QR code of a client leads: straight on to the reservation. */
@Component({
  selector: 'app-scan',
  imports: [LoadingComponent, NoticeComponent, PageHeaderComponent],
  styleUrl: '../../reservations/reservation-page.scss',
  template: `
    @if (errorMessage()) {
      <app-page-header
        heading="QR code"
        backLink="/reception/reservations"
        backLabel="Find the reservation by hand"
      />
      <app-notice>{{ errorMessage() }}</app-notice>
    } @else {
      <app-loading label="Opening the reservation..." />
    }
  `,
})
export class ScanComponent {
  protected readonly errorMessage = signal('');

  constructor() {
    const router = inject(Router);
    const token = inject(ActivatedRoute).snapshot.paramMap.get('token')!;
    inject(ReceptionReservationsService)
      .scan(token)
      .subscribe({
        next: (id) => void router.navigate(['/reception/reservations', id], { replaceUrl: true }),
        error: (error: HttpErrorResponse) => this.errorMessage.set(serverMessage(error)),
      });
  }
}
