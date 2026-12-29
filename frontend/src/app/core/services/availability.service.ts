import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { AvailableRoom, RoomFilters, StaySearch } from '../models/availability.model';

@Injectable({ providedIn: 'root' })
export class AvailabilityService {
  private readonly http = inject(HttpClient);

  /** The rooms free for the whole stay that match the filters, the cheapest first. */
  search(search: StaySearch, filters: RoomFilters = {}): Observable<AvailableRoom[]> {
    return this.http
      .get<{ rooms: AvailableRoom[] }>('/api/availability', { params: { ...search, ...filters } })
      .pipe(map((res) => res.rooms));
  }
}
