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
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 2,
    nom: 'Amina',
    email: 'amina@g-hotel.test',
    telephone: null,
    role: 'receptionist',
    isActive: true,
    createdAt: '2026-01-02T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
  },
];

describe('Staff accounts page', () => {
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
    const navigation = router.navigateByUrl('/admin/staff');
    const me = await vi.waitFor(() => http.expectOne('/api/auth/me'));
    if (role) me.flush({ user: { id: 1, nom: 'Admin', role } });
    else me.flush({}, { status: 401, statusText: 'Unauthorized' });
    await navigation;
    await harness.fixture.whenStable();
  }

  const loadList = async () => {
    http.expectOne('/api/staff').flush({ users: accounts });
    await harness.fixture.whenStable();
  };

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const row = (id: number) => page().querySelectorAll('tbody tr')[id - 1];
  const submitForm = async () => {
    page()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await harness.fixture.whenStable();
  };
  const fill = (id: string, value: string) => {
    const field = page().querySelector<HTMLInputElement>(`#${id}`)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
  };
  const click = async (element: HTMLElement) => {
    element.click();
    await harness.fixture.whenStable();
  };

  it.each([
    ['client', '/'],
    ['receptionist', '/'],
    [null, '/login'],
  ])('keeps a %s out', async (role, destination) => {
    await open(role);
    expect(router.url).toBe(destination);
    http.expectNone('/api/staff');
    http.verify();
  });

  it('lists staff with status and disables or reactivates a receptionist', async () => {
    await open();
    await loadList();

    expect(row(1).textContent).toContain('Active');
    expect(row(1).querySelector('button')).toBeNull();
    expect(row(2).textContent).toContain('Receptionist');
    expect(row(2).textContent).toContain('Active');

    await click(row(2).querySelector<HTMLElement>('button')!);
    const off = http.expectOne('/api/staff/2/status');
    expect(off.request.method).toBe('PATCH');
    expect(off.request.body).toEqual({ isActive: false });
    off.flush({ user: { ...accounts[1], isActive: false }, message: 'Staff account disabled.' });
    await harness.fixture.whenStable();

    expect(row(2).textContent).toContain('Inactive');
    expect(page().querySelector('[role=status]')?.textContent).toContain('disabled');

    await click(row(2).querySelector<HTMLElement>('button')!);
    const on = http.expectOne('/api/staff/2/status');
    expect(on.request.body).toEqual({ isActive: true });
    on.flush({
      user: { ...accounts[1], isActive: true },
      message: 'Staff account reactivated.',
    });
    await harness.fixture.whenStable();
    expect(row(2).textContent).toContain('Active');
    http.verify();
  });

  it('creates a receptionist with only name and email, and shows errors', async () => {
    await open();
    await loadList();

    fill('staff-name', 'Sonia');
    fill('staff-email', 'pas-un-email');
    await submitForm();
    http.expectNone('/api/staff');
    expect(page().querySelector('#staff-email-error')?.textContent).toContain('valid email');

    fill('staff-name', '  Sonia  ');
    fill('staff-email', 'sonia@g-hotel.test');
    await submitForm();
    const call = http.expectOne('/api/staff');
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual({ nom: '  Sonia  ', email: 'sonia@g-hotel.test' });
    call.flush(
      {
        user: {
          ...accounts[1],
          id: 3,
          nom: 'Sonia',
          email: 'sonia@g-hotel.test',
        },
        message: 'Receptionist account created. An invitation link has been created.',
      },
      { status: 201, statusText: 'Created' },
    );
    await harness.fixture.whenStable();
    expect(page().querySelectorAll('tbody tr')).toHaveLength(3);
    expect(page().querySelector('[role=status]')?.textContent).toContain('invitation link');

    fill('staff-name', 'Doublon');
    fill('staff-email', 'amina@g-hotel.test');
    await submitForm();
    http.expectOne('/api/staff').flush(
      { message: 'An account with this email already exists.' },
      { status: 409, statusText: 'Conflict' },
    );
    await harness.fixture.whenStable();
    expect(page().querySelector('[role=alert]')?.textContent?.trim()).toBe(
      'An account with this email already exists.',
    );
    http.verify();
  });
});
