import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Promotion, PromotionPayload } from '../models/promotion.model';

@Injectable({ providedIn: 'root' })
export class PromotionsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/promotions';

  list(): Observable<Promotion[]> {
    return this.http
      .get<{ promotions: Promotion[] }>(this.baseUrl)
      .pipe(map((res) => res.promotions));
  }

  get(id: number): Observable<Promotion> {
    return this.http
      .get<{ promotion: Promotion }>(`${this.baseUrl}/${id}`)
      .pipe(map((res) => res.promotion));
  }

  create(payload: PromotionPayload): Observable<Promotion> {
    return this.http
      .post<{ promotion: Promotion }>(this.baseUrl, payload)
      .pipe(map((res) => res.promotion));
  }

  replace(id: number, payload: PromotionPayload): Observable<Promotion> {
    return this.http
      .put<{ promotion: Promotion }>(`${this.baseUrl}/${id}`, payload)
      .pipe(map((res) => res.promotion));
  }

  remove(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
