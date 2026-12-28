import { Injectable, computed, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of, tap } from 'rxjs';
import {
  AuthResponse,
  MessageResponse,
  ProfileResponse,
  User,
} from '../models/auth.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly baseUrl = '/api/auth';
  private readonly profileUrl = '/api/profile';
  private readonly _user = signal<User | null>(null);
  private readonly _loaded = signal(false);

  readonly user = this._user.asReadonly();
  readonly isAuthenticated = computed(() => this._user() !== null);
  readonly loaded = this._loaded.asReadonly();

  constructor(private readonly http: HttpClient) {}

  register(payload: {
    nom: string;
    email: string;
    telephone: string;
    motDePasse: string;
  }): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.baseUrl}/register`, payload, { withCredentials: true })
      .pipe(tap((res) => this._user.set(res.user)));
  }

  login(payload: {
    email: string;
    motDePasse: string;
    seSouvenir?: boolean;
  }): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.baseUrl}/login`, payload, { withCredentials: true })
      .pipe(tap((res) => this._user.set(res.user)));
  }

  logout(): Observable<MessageResponse> {
    return this.http
      .post<MessageResponse>(`${this.baseUrl}/logout`, {}, { withCredentials: true })
      .pipe(tap(() => this._user.set(null)));
  }

  me(): Observable<AuthResponse | null> {
    return this.http.get<AuthResponse>(`${this.baseUrl}/me`, { withCredentials: true }).pipe(
      tap((res) => {
        this._user.set(res.user);
        this._loaded.set(true);
      }),
      catchError(() => {
        this._user.set(null);
        this._loaded.set(true);
        return of(null);
      }),
    );
  }

  forgotPassword(email: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(
      `${this.baseUrl}/forgot-password`,
      { email },
      { withCredentials: true },
    );
  }

  resetPassword(token: string, nouveauMotDePasse: string): Observable<MessageResponse> {
    // The server ends every session of the account.
    return this.http
      .post<MessageResponse>(
        `${this.baseUrl}/reset-password`,
        { token, nouveauMotDePasse },
        { withCredentials: true },
      )
      .pipe(tap(() => this._user.set(null)));
  }

  updateProfile(payload: {
    nom: string;
    email: string;
    telephone: string;
  }): Observable<ProfileResponse> {
    return this.http
      .put<ProfileResponse>(this.profileUrl, payload, { withCredentials: true })
      .pipe(tap((res) => this._user.set(res.user)));
  }

  changePassword(payload: {
    ancienMotDePasse: string;
    nouveauMotDePasse: string;
  }): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(`${this.profileUrl}/password`, payload, {
      withCredentials: true,
    });
  }

  clearSession(): void {
    this._user.set(null);
  }
}
