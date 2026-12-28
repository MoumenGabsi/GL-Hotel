import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import type { Role } from '../models/auth.model';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.loaded()) {
    return auth.isAuthenticated() ? true : router.createUrlTree(['/login']);
  }

  return auth.me().pipe(
    map((res) => (res?.user ? true : router.createUrlTree(['/login']))),
    catchError(() => of(router.createUrlTree(['/login']))),
  );
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.loaded()) {
    return auth.isAuthenticated() ? router.createUrlTree(['/']) : true;
  }

  return auth.me().pipe(
    map((res) => (res?.user ? router.createUrlTree(['/']) : true)),
    catchError(() => of(true)),
  );
};

/** Allows only the given roles; the server checks the role again on every request. */
export function roleGuard(...roles: Role[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);

    const decide = () => {
      if (!auth.isAuthenticated()) return router.createUrlTree(['/login']);
      return roles.includes(auth.user()!.role) ? true : router.createUrlTree(['/']);
    };
    return auth.loaded() ? decide() : auth.me().pipe(map(decide));
  };
}

export const adminGuard = roleGuard('admin');
export const receptionGuard = roleGuard('receptionist', 'admin');
