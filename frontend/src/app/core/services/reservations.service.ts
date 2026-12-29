import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Quote, Reservation, Stay } from '../models/reservation.model';

/** The reservations of the logged-in client. */
@Injectable({ providedIn: 'root' })
export class ReservationsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/reservations';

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
}
