import { Routes } from '@angular/router';
import {
  adminGuard,
  authGuard,
  guestGuard,
  receptionGuard,
  roleGuard,
} from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Hotel Del Luna',
    canActivate: [authGuard],
    loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'rooms',
    title: 'Hotel Del Luna | Find a room',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/room-search/room-search.component').then((m) => m.RoomSearchComponent),
  },
  {
    path: 'book/:roomId',
    title: 'Hotel Del Luna | Review your stay',
    canActivate: [roleGuard('client')],
    loadComponent: () =>
      import('./features/reservations/book/book.component').then((m) => m.BookComponent),
  },
  {
    path: 'reservations',
    title: 'Hotel Del Luna | My reservations',
    canActivate: [roleGuard('client')],
    loadComponent: () =>
      import('./features/reservations/list/reservation-list.component').then(
        (m) => m.ReservationListComponent,
      ),
  },
  {
    path: 'reservations/:id',
    title: 'Hotel Del Luna | Reservation',
    canActivate: [roleGuard('client')],
    loadComponent: () =>
      import('./features/reservations/detail/reservation-detail.component').then(
        (m) => m.ReservationDetailComponent,
      ),
  },
  {
    path: 'reservations/:id/edit',
    title: 'Hotel Del Luna | Change a reservation',
    canActivate: [roleGuard('client')],
    loadComponent: () =>
      import('./features/reservations/edit/reservation-edit.component').then(
        (m) => m.ReservationEditComponent,
      ),
  },
  {
    path: 'profile',
    title: 'Hotel Del Luna | Profile',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/profile/profile.component').then((m) => m.ProfileComponent),
  },
  {
    path: 'login',
    title: 'Hotel Del Luna | Login',
    data: { fullPage: true },
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    title: 'Hotel Del Luna | Sign up',
    data: { fullPage: true },
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/register/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'forgot-password',
    title: 'Hotel Del Luna | Forgot password',
    data: { fullPage: true },
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/forgot-password/forgot-password.component').then(
        (m) => m.ForgotPasswordComponent,
      ),
  },
  {
    // No guard: a reset link also works for someone already logged in.
    path: 'reset-password',
    title: 'Hotel Del Luna | Reset password',
    data: { fullPage: true },
    loadComponent: () =>
      import('./features/auth/reset-password/reset-password.component').then(
        (m) => m.ResetPasswordComponent,
      ),
  },
  {
    path: 'admin/dashboard',
    title: 'Hotel Del Luna | Dashboard',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./features/admin/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'admin/rooms',
    canActivate: [adminGuard],
    children: [
      {
        path: '',
        title: 'Hotel Del Luna | Rooms',
        loadComponent: () =>
          import('./features/admin/rooms/room-list/room-list.component').then(
            (m) => m.RoomListComponent,
          ),
      },
      {
        path: 'new',
        title: 'Hotel Del Luna | Add a room',
        loadComponent: () =>
          import('./features/admin/rooms/room-form/room-form.component').then(
            (m) => m.RoomFormComponent,
          ),
      },
      {
        path: ':id/edit',
        title: 'Hotel Del Luna | Edit room',
        loadComponent: () =>
          import('./features/admin/rooms/room-form/room-form.component').then(
            (m) => m.RoomFormComponent,
          ),
      },
    ],
  },
  {
    path: 'admin/amenities',
    title: 'Hotel Del Luna | Amenities',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./features/admin/amenities/amenities.component').then((m) => m.AmenitiesComponent),
  },
  {
    path: 'admin/prices',
    title: 'Hotel Del Luna | Prices',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./features/admin/prices/prices.component').then((m) => m.PricesComponent),
  },
  {
    path: 'admin/promotions',
    canActivate: [adminGuard],
    children: [
      {
        path: '',
        title: 'Hotel Del Luna | Promotions',
        loadComponent: () =>
          import('./features/admin/promotions/promotion-list/promotion-list.component').then(
            (m) => m.PromotionListComponent,
          ),
      },
      {
        path: 'new',
        title: 'Hotel Del Luna | Add a promotion',
        loadComponent: () =>
          import('./features/admin/promotions/promotion-form/promotion-form.component').then(
            (m) => m.PromotionFormComponent,
          ),
      },
      {
        path: ':id/edit',
        title: 'Hotel Del Luna | Edit promotion',
        loadComponent: () =>
          import('./features/admin/promotions/promotion-form/promotion-form.component').then(
            (m) => m.PromotionFormComponent,
          ),
      },
    ],
  },
  {
    path: 'admin/users',
    canActivate: [adminGuard],
    title: 'Hotel Del Luna | Users and roles',
    loadComponent: () =>
      import('./features/admin/users/users-page.component').then((m) => m.UsersPageComponent),
  },
  {
    path: 'admin/staff',
    canActivate: [adminGuard],
    title: 'Hotel Del Luna | Staff accounts',
    loadComponent: () =>
      import('./features/admin/staff/staff-page.component').then((m) => m.StaffPageComponent),
  },
  {
    path: 'reception/rooms',
    title: 'Hotel Del Luna | Room status',
    canActivate: [receptionGuard],
    loadComponent: () =>
      import('./features/reception/room-status/room-status.component').then(
        (m) => m.RoomStatusComponent,
      ),
  },
  {
    path: 'reception/today',
    title: 'Hotel Del Luna | Today',
    canActivate: [receptionGuard],
    loadComponent: () =>
      import('./features/reception/today/today.component').then((m) => m.TodayComponent),
  },
  {
    // In the QR codes already sent to clients: do not rename it.
    path: 'reception/scan/:token',
    title: 'Hotel Del Luna | QR code',
    canActivate: [receptionGuard],
    loadComponent: () =>
      import('./features/reception/scan/scan.component').then((m) => m.ScanComponent),
  },
  {
    path: 'reception/reservations',
    title: 'Hotel Del Luna | Reservations',
    canActivate: [receptionGuard],
    loadComponent: () =>
      import('./features/reception/reservations/reception-list.component').then(
        (m) => m.ReceptionListComponent,
      ),
  },
  {
    path: 'reception/reservations/new',
    title: 'Hotel Del Luna | Desk reservation',
    canActivate: [receptionGuard],
    loadComponent: () =>
      import('./features/reception/desk-booking/desk-booking.component').then(
        (m) => m.DeskBookingComponent,
      ),
  },
  {
    path: 'reception/reservations/:id',
    title: 'Hotel Del Luna | Reservation',
    canActivate: [receptionGuard],
    loadComponent: () =>
      import('./features/reception/reservation/reception-reservation.component').then(
        (m) => m.ReceptionReservationComponent,
      ),
  },
  {
    path: 'reception/reservations/:id/invoice',
    title: 'Hotel Del Luna | Invoice',
    canActivate: [receptionGuard],
    loadComponent: () =>
      import('./features/reception/invoice/invoice.component').then((m) => m.InvoiceComponent),
  },
  { path: '**', redirectTo: '' },
];
