import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export interface Occupancy {
  occupiedNights: number;
  availableNights: number;
  /** Null when there was no room at all. */
  percent: number | null;
}

export interface Dashboard {
  today: Occupancy;
  /** YYYY-MM-DD, both included. */
  from: string;
  to: string;
  occupancy: Occupancy;
  revenueMillimes: number;
  arrivals: number;
  departures: number;
  cancellations: number;
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);

  figures(from: string, to: string): Observable<Dashboard> {
    return this.http.get<Dashboard>('/api/dashboard', { params: { from, to } });
  }
}
