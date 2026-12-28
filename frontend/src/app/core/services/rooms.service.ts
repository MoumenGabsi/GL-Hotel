import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Room, RoomPayload, RoomType } from '../models/room.model';

@Injectable({ providedIn: 'root' })
export class RoomsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/rooms';

  list(): Observable<Room[]> {
    return this.http.get<{ rooms: Room[] }>(this.baseUrl).pipe(map((res) => res.rooms));
  }

  types(): Observable<RoomType[]> {
    return this.http
      .get<{ roomTypes: RoomType[] }>('/api/room-types')
      .pipe(map((res) => res.roomTypes));
  }

  /** Returns how many rooms changed. */
  setTypePrice(typeId: number, pricePerNightMillimes: number): Observable<number> {
    return this.http
      .patch<{ updatedRooms: number }>(`/api/room-types/${typeId}/price`, { pricePerNightMillimes })
      .pipe(map((res) => res.updatedRooms));
  }

  get(id: number): Observable<Room> {
    return this.http.get<{ room: Room }>(`${this.baseUrl}/${id}`).pipe(map((res) => res.room));
  }

  create(payload: RoomPayload): Observable<Room> {
    return this.http.post<{ room: Room }>(this.baseUrl, payload).pipe(map((res) => res.room));
  }

  update(id: number, payload: RoomPayload): Observable<Room> {
    return this.http
      .patch<{ room: Room }>(`${this.baseUrl}/${id}`, payload)
      .pipe(map((res) => res.room));
  }

  remove(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  addPhotos(id: number, files: File[]): Observable<Room> {
    const body = new FormData();
    for (const file of files) body.append('photos', file);
    return this.http
      .post<{ room: Room }>(`${this.baseUrl}/${id}/photos`, body)
      .pipe(map((res) => res.room));
  }

  removePhoto(id: number, photoId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}/photos/${photoId}`);
  }
}
