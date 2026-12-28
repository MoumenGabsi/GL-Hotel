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

  markClean(id: number): Observable<RoomWithStatus> {
    return this.http
      .post<{ room: RoomWithStatus }>(`${this.baseUrl}/${id}/clean`, {})
      .pipe(map((res) => res.room));
  }
}
