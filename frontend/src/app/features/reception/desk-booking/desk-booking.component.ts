import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AvailableRoom, StaySearch } from '../../../core/models/availability.model';
import { Quote } from '../../../core/models/reservation.model';
import { AvailabilityService } from '../../../core/services/availability.service';
import {
  ClientSummary,
  DeskSource,
  ReceptionReservationsService,
} from '../../../core/services/reception-reservations.service';
import { addDays, formatDate, hotelToday, nightCount } from '../../../shared/hotel-date';
import { formatTnd } from '../../../shared/money';
import { serverMessage } from '../../../shared/server-message';
import {
  ARRIVAL_ERRORS,
  arrivalValidators,
  guestsValidators,
  validStay,
} from '../../../shared/stay-validators';
import {
  ButtonComponent,
  EmptyStateComponent,
  FieldComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  PanelComponent,
  PriceComponent,
  fieldError,
} from '../../../shared/ui';

@Component({
  selector: 'app-desk-booking',
  imports: [
    ReactiveFormsModule,
    ButtonComponent,
    EmptyStateComponent,
    FieldComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    PanelComponent,
    PriceComponent,
  ],
  styleUrl: './desk-booking.component.scss',
  templateUrl: './desk-booking.component.html',
})
export class DeskBookingComponent {
  private readonly fb = inject(FormBuilder);
  private readonly availability = inject(AvailabilityService);
  private readonly desk = inject(ReceptionReservationsService);

  protected readonly today = hotelToday();
  protected readonly arrivalErrors = ARRIVAL_ERRORS;
  protected readonly fieldError = fieldError;
  protected readonly formatDate = formatDate;
  protected readonly formatTnd = formatTnd;

  protected readonly source = signal<DeskSource>('on_site');
  protected readonly customerKind = signal<'existing' | 'guest'>('existing');

  protected readonly clientQuery = this.fb.control('', { nonNullable: true });
  protected readonly clients = signal<ClientSummary[]>([]);
  protected readonly clientsSearched = signal(false);
  protected readonly searchingClients = signal(false);
  protected readonly selectedClient = signal<ClientSummary | null>(null);

  protected readonly guestForm = this.fb.group({
    guestName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    guestPhone: [
      '',
      [
        Validators.required,
        Validators.minLength(4),
        Validators.maxLength(30),
        Validators.pattern(/^[+\d][\d\s().-]{3,29}$/),
      ],
    ],
  });

  protected readonly stayForm = this.fb.group(
    {
      checkIn: ['', arrivalValidators],
      checkOut: ['', Validators.required],
      guests: [1 as number | null, guestsValidators],
    },
    { validators: validStay },
  );

  protected readonly searchingRooms = signal(false);
  protected readonly rooms = signal<AvailableRoom[] | null>(null);
  /** The stay the rooms and prices on screen are for, whatever the form says since. */
  private readonly search = signal<StaySearch | null>(null);
  protected readonly selectedRoom = signal<AvailableRoom | null>(null);
  protected readonly quote = signal<Quote | null>(null);
  protected readonly quoting = signal(false);
  protected readonly booking = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly success = signal<{ number: string; source: DeskSource } | null>(null);

  protected pickKind(kind: 'existing' | 'guest'): void {
    this.customerKind.set(kind);
    this.selectedClient.set(null);
    this.errorMessage.set('');
  }

  protected searchClients(): void {
    this.searchingClients.set(true);
    this.errorMessage.set('');
    this.desk.searchClients(this.clientQuery.value.trim()).subscribe({
      next: (clients) => {
        this.searchingClients.set(false);
        this.clientsSearched.set(true);
        this.clients.set(clients);
      },
      error: (error: HttpErrorResponse) => {
        this.searchingClients.set(false);
        this.errorMessage.set(serverMessage(error));
      },
    });
  }

  protected selectClient(client: ClientSummary): void {
    this.selectedClient.set(client);
  }

  protected earliestDeparture(): string {
    return addDays(this.stayForm.value.checkIn || this.today, 1);
  }

  protected departureError(): string {
    const { checkOut } = this.stayForm.controls;
    const stay = this.stayForm.getError('stay') as string | null;
    return (checkOut.touched && stay) || fieldError(checkOut, 'Departure is required.');
  }

  protected searchRooms(): void {
    this.stayForm.markAllAsTouched();
    if (this.stayForm.invalid) return;
    this.errorMessage.set('');
    this.success.set(null);
    this.quote.set(null);
    this.selectedRoom.set(null);
    this.rooms.set(null);
    this.searchingRooms.set(true);
    const search = this.stayForm.getRawValue() as StaySearch;
    this.search.set(search);
    this.availability.search(search).subscribe({
      next: (rooms) => {
        this.searchingRooms.set(false);
        this.rooms.set(rooms);
      },
      error: (error: HttpErrorResponse) => {
        this.searchingRooms.set(false);
        this.errorMessage.set(serverMessage(error));
      },
    });
  }

  protected perNight(room: AvailableRoom): string {
    const { checkIn, checkOut } = this.search()!;
    return formatTnd(Math.round(room.stay.totalMillimes / nightCount(checkIn, checkOut)));
  }

  protected offer(room: AvailableRoom): number | null {
    return room.stay.totalMillimes < room.stay.usualTotalMillimes ? room.stay.totalMillimes : null;
  }

  protected selectRoom(room: AvailableRoom): void {
    this.selectedRoom.set(room);
    this.quote.set(null);
    this.success.set(null);
    this.loadQuote();
  }

  protected confirm(q: Quote): void {
    if (this.booking()) return;
    const customer = this.resolveCustomer();
    if (!customer) return;

    this.booking.set(true);
    this.errorMessage.set('');
    this.desk
      .book({
        // Exactly what the quote on screen says.
        roomId: q.room.id,
        checkIn: q.checkIn,
        checkOut: q.checkOut,
        guests: q.guests,
        expectedTotalMillimes: q.totalMillimes,
        source: this.source(),
        ...customer,
      })
      .subscribe({
        next: (reservation) => {
          this.booking.set(false);
          this.success.set({ number: reservation.number, source: this.source() });
          this.quote.set(null);
          this.selectedRoom.set(null);
          this.rooms.set(null);
          // The next booking is for somebody else.
          this.selectedClient.set(null);
          this.guestForm.reset();
        },
        error: (error: HttpErrorResponse) => {
          this.booking.set(false);
          if (error.status === 409) this.loadQuote();
          // Last: loading the quote clears the message.
          this.errorMessage.set(serverMessage(error));
        },
      });
  }

  private loadQuote(): void {
    const room = this.selectedRoom();
    if (!room) return;
    this.quote.set(null);
    this.quoting.set(true);
    this.errorMessage.set('');
    this.desk.quote({ roomId: room.id, ...this.search()! }).subscribe({
      next: (quote) => {
        this.quoting.set(false);
        this.quote.set(quote);
      },
      error: (error: HttpErrorResponse) => {
        this.quoting.set(false);
        this.errorMessage.set(serverMessage(error));
      },
    });
  }

  private resolveCustomer(): { userId: number } | { guestName: string; guestPhone: string } | null {
    if (this.customerKind() === 'existing') {
      const client = this.selectedClient();
      if (!client) {
        this.errorMessage.set('Select an existing client, or switch to guest details.');
        return null;
      }
      return { userId: client.id };
    }
    this.guestForm.markAllAsTouched();
    if (this.guestForm.invalid) {
      this.errorMessage.set('Enter the guest name and phone number.');
      return null;
    }
    const { guestName, guestPhone } = this.guestForm.getRawValue();
    return { guestName: guestName!.trim(), guestPhone: guestPhone!.trim() };
  }
}
