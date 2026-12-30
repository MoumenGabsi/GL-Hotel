import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { AvailableRoom, StaySearch } from '../models/availability.model';
import {
  DayStay,
  Invoice,
  PaymentMethod,
  ReceptionReservation,
  ReceptionSummary,
} from '../models/reception.model';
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

  /** By part of the number, or of the customer's name, phone or e-mail. */
  search(query: string): Observable<ReceptionSummary[]> {
    return this.http
      .get<{ reservations: ReceptionSummary[] }>('/api/reception/reservations', {
        params: { query },
      })
      .pipe(map((res) => res.reservations));
  }

  get(id: number): Observable<ReceptionReservation> {
    return this.http
      .get<{ reservation: ReceptionReservation }>(`/api/reception/reservations/${id}`)
      .pipe(map((res) => res.reservation));
  }

  today(): Observable<{ date: string; arrivals: DayStay[]; departures: DayStay[] }> {
    return this.http.get<{ date: string; arrivals: DayStay[]; departures: DayStay[] }>(
      '/api/reception/today',
    );
  }

  /** The id of the reservation a QR code belongs to. */
  scan(token: string): Observable<number> {
    return this.http
      .get<{ reservationId: number }>(`/api/reception/scan/${encodeURIComponent(token)}`)
      .pipe(map((res) => res.reservationId));
  }

  checkIn(id: number): Observable<ReceptionReservation> {
    return this.http
      .post<{ reservation: ReceptionReservation }>(`/api/reception/reservations/${id}/check-in`, {})
      .pipe(map((res) => res.reservation));
  }

  /** Refused until the invoice is paid. */
  checkOut(id: number): Observable<ReceptionReservation> {
    return this.http
      .post<{ reservation: ReceptionReservation }>(
        `/api/reception/reservations/${id}/check-out`,
        {},
      )
      .pipe(map((res) => res.reservation));
  }

  /** Null until it is issued. */
  invoice(id: number): Observable<Invoice | null> {
    return this.http
      .get<{ invoice: Invoice | null }>(`/api/reception/reservations/${id}/invoice`)
      .pipe(map((res) => res.invoice));
  }

  issueInvoice(id: number): Observable<Invoice> {
    return this.http
      .post<{ invoice: Invoice }>(`/api/reception/reservations/${id}/invoice`, {})
      .pipe(map((res) => res.invoice));
  }

  /** Refused if the rest to pay is no longer the one on screen. */
  pay(
    id: number,
    payment: {
      method: PaymentMethod;
      amountMillimes: number;
      expectedRemainingMillimes: number;
    },
  ): Observable<Invoice> {
    return this.http
      .post<{ invoice: Invoice }>(`/api/reception/reservations/${id}/payments`, payment)
      .pipe(map((res) => res.invoice));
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
