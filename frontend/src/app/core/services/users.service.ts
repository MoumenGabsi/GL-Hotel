import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { type Role, type User } from '../models/auth.model';

export interface RoleUpdateResponse {
  user: User;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly url = '/api/users';

  constructor(private readonly http: HttpClient) {}

  list(): Observable<User[]> {
    return this.http
      .get<{ users: User[] }>(this.url, { withCredentials: true })
      .pipe(map((res) => res.users));
  }

  setRole(id: number, role: Role): Observable<RoleUpdateResponse> {
    return this.http.patch<RoleUpdateResponse>(
      `${this.url}/${id}/role`,
      { role },
      { withCredentials: true },
    );
  }
}
