import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AvailableRoom, StaySearch } from '../../../core/models/availability.model';
import { Reservation } from '../../../core/models/reservation.model';
import { ReservationsService } from '../../../core/services/reservations.service';
import { ConfirmDialogComponent } from '../../../shared/confirm-dialog/confirm-dialog.component';
import { formatDate, hotelToday } from '../../../shared/hotel-date';
import { formatTnd } from '../../../shared/money';
import { serverMessage } from '../../../shared/server-message';
import {
  ARRIVAL_ERRORS,
  arrivalValidators,
  guestsValidators,
  validStay,
} from '../../../shared/stay-validators';
import {
  BadgeComponent,
  ButtonComponent,
  EmptyStateComponent,
  FieldComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  PanelComponent,
  TableComponent,
  fieldError,
} from '../../../shared/ui';

/** Moves a reservation to other dates, another room, or both. */
@Component({
  selector: 'app-reservation-edit',
  imports: [
    ReactiveFormsModule,
    ConfirmDialogComponent,
    BadgeComponent,
    ButtonComponent,
    EmptyStateComponent,
    FieldComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    PanelComponent,
    TableComponent,
  ],
  styleUrls: ['../reservation-page.scss', './reservation-edit.component.scss'],
  templateUrl: './reservation-edit.component.html',
})
export class ReservationEditComponent {
  private readonly reservationsApi = inject(ReservationsService);
  private readonly router = inject(Router);
  protected readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  protected readonly today = hotelToday();
  protected readonly arrivalErrors = ARRIVAL_ERRORS;
  protected readonly fieldError = fieldError;
  protected readonly formatDate = formatDate;
  protected readonly formatTnd = formatTnd;
  protected readonly reservation = signal<Reservation | null>(null);
  /** The rooms for the dates last searched, whatever the form says since. */
  protected readonly options = signal<{ search: StaySearch; rooms: AvailableRoom[] } | null>(null);
  protected readonly searching = signal(false);
  protected readonly errorMessage = signal('');
  /** The room chosen, while the change is being confirmed. */
  protected readonly chosen = signal<AvailableRoom | null>(null);
  protected readonly saving = signal(false);

  protected readonly form = inject(FormBuilder).group(
    {
      checkIn: ['', arrivalValidators],
      checkOut: ['', Validators.required],
      guests: [1 as number | null, guestsValidators],
    },
    { validators: validStay },
  );

  constructor() {
    this.reservationsApi.get(this.id).subscribe({
      next: (reservation) => {
        this.reservation.set(reservation);
        const { checkIn, checkOut, guests } = reservation;
        this.form.setValue({ checkIn, checkOut, guests });
        if (reservation.canChange) this.showRooms();
      },
      error: (error: HttpErrorResponse) => this.errorMessage.set(serverMessage(error)),
    });
  }

  protected departureError(): string {
    const { checkOut } = this.form.controls;
    const stay = this.form.getError('stay') as string | null;
    return (checkOut.touched && stay) || fieldError(checkOut, 'Departure is required.');
  }

  protected isCurrent(current: Reservation, room: AvailableRoom, search: StaySearch): boolean {
    return (
      room.id === current.room.id &&
      search.checkIn === current.checkIn &&
      search.checkOut === current.checkOut &&
      search.guests === current.guests
    );
  }

  protected question(current: Reservation, room: AvailableRoom): string {
    const { checkIn, checkOut } = this.options()!.search;
    return (
      `${room.type.name}, room ${room.number}, ${formatDate(checkIn)} to ${formatDate(checkOut)}. ` +
      `The total will be ${formatTnd(room.stay.totalMillimes)} instead of ${formatTnd(current.totalMillimes)}.`
    );
  }

  protected showRooms(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.searching()) return;
    this.errorMessage.set('');
    this.loadRooms(this.form.getRawValue() as StaySearch);
  }

  protected choose(room: AvailableRoom): void {
    this.errorMessage.set('');
    this.chosen.set(room);
  }

  protected save(room: AvailableRoom): void {
    if (this.saving()) return;
    this.saving.set(true);
    const { search } = this.options()!;
    const stay = { ...search, roomId: room.id };
    this.reservationsApi.change(this.id, stay, room.stay.totalMillimes).subscribe({
      next: () =>
        void this.router.navigate(['/reservations', this.id], {
          state: { message: 'Your reservation has been changed.' },
        }),
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.chosen.set(null);
        this.errorMessage.set(serverMessage(error));
        // The price changed, or somebody took the room.
        if (error.status === 409) this.loadRooms(search);
      },
    });
  }

  private loadRooms(search: StaySearch): void {
    this.options.set(null);
    this.searching.set(true);
    this.reservationsApi.options(this.id, search).subscribe({
      next: (rooms) => {
        this.searching.set(false);
        this.options.set({ search, rooms });
      },
      error: (error: HttpErrorResponse) => {
        this.searching.set(false);
        this.errorMessage.set(serverMessage(error));
      },
    });
  }
}
