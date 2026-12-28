import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';

const accounts = [
  {
    id: 1,
    nom: 'Admin',
    email: 'admin@g-hotel.test',
    telephone: null,
    role: 'admin',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 2,
    nom: 'Jean',
    email: 'jean@g-hotel.test',
    telephone: '20000000',
    role: 'client',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

describe('Users and roles page', () => {
  let http: HttpTestingController;
  let router: Router;
  let harness: RouterTestingHarness;

  async function open(role: string | null = 'admin') {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    harness.fixture.autoDetectChanges();
    const navigation = router.navigateByUrl('/admin/users');
    const me = await vi.waitFor(() => http.expectOne('/api/auth/me'));
    if (role) me.flush({ user: { id: 1, nom: 'Admin', role } });
    else me.flush({}, { status: 401, statusText: 'Unauthorized' });
    await navigation;
    await harness.fixture.whenStable();
  }

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const select = (id: number) => page().querySelector<HTMLSelectElement>(`#role-${id}`)!;
  const choose = async (id: number, role: string) => {
    const field = select(id);
    field.value = role;
    field.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
  };

  it.each([
    ['client', '/'],
    ['receptionist', '/'],
    [null, '/login'],
  ])('keeps a %s out', async (role, destination) => {
    await open(role);
    expect(router.url).toBe(destination);
    http.expectNone('/api/users');
    http.verify();
  });

  it('lists the accounts, disables the own role and saves a role change', async () => {
    await open();
    http.expectOne('/api/users').flush({ users: accounts });
    await harness.fixture.whenStable();

    expect(page().querySelectorAll('tbody tr')).toHaveLength(2);
    expect(select(1).disabled).toBe(true);
    // Each account shows its own role from the start, not the first of the list.
    expect(select(1).value).toBe('admin');
    expect(select(2).value).toBe('client');
    expect(Array.from(select(2).options).map((o) => o.value)).toEqual([
      'client',
      'receptionist',
      'admin',
    ]);

    await choose(2, 'receptionist');
    const call = http.expectOne('/api/users/2/role');
    expect(call.request.method).toBe('PATCH');
    expect(call.request.body).toEqual({ role: 'receptionist' });
    call.flush({
      user: { ...accounts[1], role: 'receptionist' },
      message: 'Role updated.',
    });
    await harness.fixture.whenStable();

    expect(select(2).value).toBe('receptionist');
    expect(page().querySelector('[role=status]')?.textContent).toContain('Receptionist');
    http.verify();
  });

  it('shows a refused change and resets the selector', async () => {
    await open();
    http.expectOne('/api/users').flush({ users: accounts });
    await harness.fixture.whenStable();

    await choose(2, 'admin');
    http
      .expectOne('/api/users/2/role')
      .flush(
        { message: 'You are not allowed to do this.' },
        { status: 403, statusText: 'Forbidden' },
      );
    await harness.fixture.whenStable();

    expect(page().querySelector('[role=alert]')?.textContent).toBe(
      'You are not allowed to do this.',
    );
    expect(select(2).value).toBe('client');
    http.verify();
  });
});
