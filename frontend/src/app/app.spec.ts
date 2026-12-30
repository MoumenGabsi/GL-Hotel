import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  const user = { id: 1, nom: 'Jean', email: 'jean@g-hotel.test', role: 'client' };

  /** Opens a page; the first thing the app asks is who is logged in. */
  async function open(url: string, loggedIn: boolean, role = 'client') {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const navigation = router.navigateByUrl(url);
    const http = TestBed.inject(HttpTestingController);
    const me = await vi.waitFor(() => http.expectOne('/api/auth/me'));
    if (loggedIn) me.flush({ user: { ...user, role } });
    else me.flush({}, { status: 401, statusText: 'Unauthorized' });
    await navigation;
    await fixture.whenStable();
    fixture.detectChanges();
    return { router, page: fixture.nativeElement as HTMLElement };
  }

  it('sends a visitor to the login page, shown without the header', async () => {
    const { router, page } = await open('/', false);
    expect(router.url).toBe('/login');
    expect(page.querySelector('h1')?.textContent).toContain('Welcome back');
    expect(page.querySelector('.topbar')).toBeNull();
  });

  it('shows the header with a logout button once logged in', async () => {
    const { router, page } = await open('/login', true);
    expect(router.url).toBe('/');
    expect(page.querySelector('.topbar .logout')).not.toBeNull();
  });

  it.each([
    ['client', ['Search', 'My reservations', 'Profile']],
    ['receptionist', ['Search', 'Today', 'Room status', 'Reservations', 'Desk booking', 'Profile']],
    [
      'admin',
      [
        'Search',
        'Today',
        'Room status',
        'Reservations',
        'Desk booking',
        'Dashboard',
        'Rooms',
        'Amenities',
        'Prices',
        'Promotions',
        'Staff',
        'Users',
        'Profile',
      ],
    ],
  ])('shows a %s only their own menu', async (role, links) => {
    const { page } = await open('/', true, role);
    const shown = [...page.querySelectorAll('.nav .link')].map((link) => link.textContent);
    expect(shown).toEqual(links);
  });
});
