import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';

describe('Amenity administration', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  beforeEach(() => {
    // jsdom may not implement modal dialogs.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
  });

  async function open(role = 'admin') {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    harness.fixture.autoDetectChanges();
    const navigation = router.navigateByUrl('/admin/amenities');
    const me = await vi.waitFor(() => http.expectOne('/api/auth/me'));
    me.flush({ user: { id: 1, nom: 'Test', role } });
    await navigation;
    await harness.fixture.whenStable();
  }
  async function openList() {
    await open();
    http.expectOne('/api/amenities').flush({
      amenities: [
        { id: 1, name: 'Sea view', roomCount: 2 },
        { id: 2, name: 'Wi-Fi', roomCount: 0 },
      ],
    });
    await harness.fixture.whenStable();
  }

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const names = () => [...page().querySelectorAll('.name')].map((cell) => cell.textContent);
  const click = async (selector: string) => {
    page().querySelector<HTMLElement>(selector)!.click();
    await harness.fixture.whenStable();
  };
  const send = async (id: string, value: string) => {
    const field = page().querySelector<HTMLInputElement>(`#${id}`)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    field.closest('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await harness.fixture.whenStable();
  };

  it.each(['client', 'receptionist'])('keeps a %s out', async (role) => {
    await open(role);
    expect(router.url).toBe('/');
  });

  it('adds an amenity at its place in the list', async () => {
    await openList();
    await send('name', '  ');
    http.expectNone({ method: 'POST', url: '/api/amenities' });
    expect(page().querySelector('[role=alert]')!.textContent).toContain('Name is required.');

    await send('name', 'Spa');
    const call = http.expectOne({ method: 'POST', url: '/api/amenities' });
    expect(call.request.body).toEqual({ name: 'Spa' });
    call.flush({ amenity: { id: 3, name: 'Spa', roomCount: 0 } });
    await harness.fixture.whenStable();
    expect(names()).toEqual(['Sea view', 'Spa', 'Wi-Fi']);
    expect(page().querySelector<HTMLInputElement>('#name')!.value).toBe('');
    expect(page().querySelector('[role=alert]')).toBeNull();
  });

  it('says when a name is taken, and keeps the old one', async () => {
    await openList();
    await click('.edit');
    expect(page().querySelector<HTMLInputElement>('#rename')!.value).toBe('Sea view');
    await send('rename', 'wi-fi');
    http
      .expectOne({ method: 'PATCH', url: '/api/amenities/1' })
      .flush({ message: 'Already exists.' }, { status: 409, statusText: 'Conflict' });
    await harness.fixture.whenStable();
    expect(page().querySelector('[role=alert]')!.textContent).toContain('Already exists.');

    await send('rename', 'Zen garden');
    http
      .expectOne({ method: 'PATCH', url: '/api/amenities/1' })
      .flush({ amenity: { id: 1, name: 'Zen garden', roomCount: 2 } });
    await harness.fixture.whenStable();
    expect(names()).toEqual(['Wi-Fi', 'Zen garden']);
  });

  it('says how many rooms lose an amenity before deleting it', async () => {
    await openList();
    await click('tbody .danger');
    expect(page().querySelector('dialog')!.textContent).toContain('removed from 2 rooms');
    http.expectNone({ method: 'DELETE', url: '/api/amenities/1' });
    await click('dialog .danger');
    http.expectOne({ method: 'DELETE', url: '/api/amenities/1' }).flush(null);
    await harness.fixture.whenStable();
    expect(names()).toEqual(['Wi-Fi']);
  });
});
