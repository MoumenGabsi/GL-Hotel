import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { type User } from '../models/auth.model';

export interface StaffResponse {
  user: User;
  message: string;
}

/** Personnel accounts: creation with an invitation, status, and listing. */
@Injectable({ providedIn: 'root' })
export class StaffService {
  private readonly url = '/api/staff';

  constructor(private readonly http: HttpClient) {}

  list(): Observable<User[]> {
    return this.http
      .get<{ users: User[] }>(this.url, { withCredentials: true })
      .pipe(map((res) => res.users));
  }

  create(payload: { nom: string; email: string }): Observable<StaffResponse> {
    return this.http.post<StaffResponse>(this.url, payload, { withCredentials: true });
  }

  setStatus(id: number, isActive: boolean): Observable<StaffResponse> {
    return this.http.patch<StaffResponse>(
      `${this.url}/${id}/status`,
      { isActive },
      { withCredentials: true },
    );
  }
}
