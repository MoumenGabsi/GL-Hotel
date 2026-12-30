import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { AvailableRoom, StaySearch } from '../models/availability.model';
import { Quote, Reservation, Stay } from '../models/reservation.model';

export type DeskSource = 'on_site' | 'phone';

export interface ClientSummary {
  id: number;
  nom: string;
  email: string;
  telephone: string | null;
}

export interface DeskBooking {
  roomId: number;
  checkIn: string;
  checkOut: string;
  guests: number;
  expectedTotalMillimes: number;
  source: DeskSource;
  userId?: number;
  guestName?: string;
  guestPhone?: string;
}

/** Desk (receptionist/admin) booking: client lookup, quote and creation. */
@Injectable({ providedIn: 'root' })
export class ReceptionReservationsService {
  private readonly http = inject(HttpClient);

  searchClients(query: string): Observable<ClientSummary[]> {
    return this.http
      .get<{ clients: ClientSummary[] }>('/api/reception/clients', {
        params: query ? { query } : {},
      })
      .pipe(map((res) => res.clients));
  }

  quote(stay: Stay): Observable<Quote> {
    return this.http
      .get<{ quote: Quote }>('/api/reception/reservations/quote', { params: { ...stay } })
      .pipe(map((res) => res.quote));
  }

  book(payload: DeskBooking): Observable<Reservation> {
    return this.http
      .post<{ reservation: Reservation }>('/api/reception/reservations', payload)
      .pipe(map((res) => res.reservation));
  }
}
