import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { AvailableRoom, StaySearch } from '../models/availability.model';
import { Quote, Reservation, ReservationHistory, Stay } from '../models/reservation.model';

/** The reservations of the logged-in client. */
@Injectable({ providedIn: 'root' })
export class ReservationsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/reservations';

  history(): Observable<ReservationHistory> {
    return this.http.get<ReservationHistory>(this.baseUrl);
  }

  quote(stay: Stay): Observable<Quote> {
    return this.http
      .get<{ quote: Quote }>(`${this.baseUrl}/quote`, { params: { ...stay } })
      .pipe(map((res) => res.quote));
  }

  /** Refused if the total is no longer the one shown to the client. */
  book(stay: Stay, expectedTotalMillimes: number): Observable<Reservation> {
    return this.http
      .post<{ reservation: Reservation }>(this.baseUrl, { ...stay, expectedTotalMillimes })
      .pipe(map((res) => res.reservation));
  }

  get(id: number): Observable<Reservation> {
    return this.http
      .get<{ reservation: Reservation }>(`${this.baseUrl}/${id}`)
      .pipe(map((res) => res.reservation));
  }

  /** The rooms a reservation can move to, its own included, with the new total. */
  options(id: number, search: StaySearch): Observable<AvailableRoom[]> {
    return this.http
      .get<{ rooms: AvailableRoom[] }>(`${this.baseUrl}/${id}/options`, { params: { ...search } })
      .pipe(map((res) => res.rooms));
  }

  change(id: number, stay: Stay, expectedTotalMillimes: number): Observable<Reservation> {
    return this.http
      .put<{ reservation: Reservation }>(`${this.baseUrl}/${id}`, {
        ...stay,
        expectedTotalMillimes,
      })
      .pipe(map((res) => res.reservation));
  }

  cancel(id: number): Observable<Reservation> {
    return this.http
      .post<{ reservation: Reservation }>(`${this.baseUrl}/${id}/cancel`, {})
      .pipe(map((res) => res.reservation));
  }
}
