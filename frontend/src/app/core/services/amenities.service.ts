import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { AmenityUsage } from '../models/amenity.model';

@Injectable({ providedIn: 'root' })
export class AmenitiesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/amenities';

  list(): Observable<AmenityUsage[]> {
    return this.http
      .get<{ amenities: AmenityUsage[] }>(this.baseUrl)
      .pipe(map((res) => res.amenities));
  }

  create(name: string): Observable<AmenityUsage> {
    return this.http
      .post<{ amenity: AmenityUsage }>(this.baseUrl, { name })
      .pipe(map((res) => res.amenity));
  }

  rename(id: number, name: string): Observable<AmenityUsage> {
    return this.http
      .patch<{ amenity: AmenityUsage }>(`${this.baseUrl}/${id}`, { name })
      .pipe(map((res) => res.amenity));
  }

  remove(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
