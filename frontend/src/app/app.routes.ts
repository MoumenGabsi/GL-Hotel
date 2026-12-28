import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Hotel Del Luna | Login',
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  // Until there is a home page.
  { path: '', pathMatch: 'full', redirectTo: 'login' },
];
