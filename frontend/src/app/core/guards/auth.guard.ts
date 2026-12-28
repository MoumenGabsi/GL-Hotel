import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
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

/** Hides the administration pages; the server checks the role again on every request. */
export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const decide = () => {
    if (!auth.isAuthenticated()) return router.createUrlTree(['/login']);
    return auth.user()?.role === 'admin' ? true : router.createUrlTree(['/']);
  };
  return auth.loaded() ? decide() : auth.me().pipe(map(decide));
};
