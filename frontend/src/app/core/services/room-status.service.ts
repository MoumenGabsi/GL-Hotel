import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { RoomWithStatus } from '../models/room-status.model';

@Injectable({ providedIn: 'root' })
export class RoomStatusService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/room-statuses';

  list(): Observable<RoomWithStatus[]> {
    return this.http.get<{ rooms: RoomWithStatus[] }>(this.baseUrl).pipe(map((res) => res.rooms));
  }

  /** 'clean' frees the room; 'to-clean' sends a free one back to cleaning. */
  mark(id: number, state: 'clean' | 'to-clean'): Observable<RoomWithStatus> {
    return this.http
      .post<{ room: RoomWithStatus }>(`${this.baseUrl}/${id}/${state}`, {})
      .pipe(map((res) => res.room));
  }
}
