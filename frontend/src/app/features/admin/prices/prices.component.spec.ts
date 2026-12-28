import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';

describe('Prices by room type', () => {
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
    const navigation = router.navigateByUrl('/admin/prices');
    const me = await vi.waitFor(() => http.expectOne('/api/auth/me'));
    me.flush({ user: { id: 1, nom: 'Test', role } });
    await navigation;
    await harness.fixture.whenStable();
  }
  async function flushPrices(...doublePrices: number[]) {
    const double = { id: 2, name: 'Double' };
    http.expectOne('/api/room-types').flush({ roomTypes: [double, { id: 3, name: 'Suite' }] });
    http.expectOne('/api/rooms').flush({
      rooms: doublePrices.map((pricePerNightMillimes, id) => ({
        id,
        type: double,
        pricePerNightMillimes,
      })),
    });
    await harness.fixture.whenStable();
  }

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const rows = () =>
    [...page().querySelectorAll('tbody tr')].map((row) =>
      [...row.querySelectorAll('td')].slice(0, 3).map((cell) => cell.textContent!.trim()),
    );
  const click = async (selector: string) => {
    page().querySelector<HTMLElement>(selector)!.click();
    await harness.fixture.whenStable();
  };
  const submit = async (price: string) => {
    const field = page().querySelector<HTMLInputElement>('#price')!;
    field.value = price;
    field.dispatchEvent(new Event('input'));
    field.closest('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await harness.fixture.whenStable();
  };

  it.each(['client', 'receptionist'])('keeps a %s out', async (role) => {
    await open(role);
    expect(router.url).toBe('/');
  });

  it('shows the prices of each type', async () => {
    await open();
    await flushPrices(150_000, 165_500);
    expect(rows()).toEqual([
      ['Double', '2 rooms', '150.000 to 165.500 TND'],
      ['Suite', '0 rooms', ''],
    ]);
    expect(page().querySelectorAll('.edit').length).toBe(1);
  });

  it('changes the price of a type after a confirmation', async () => {
    await open();
    await flushPrices(150_000, 165_500);
    await click('.edit');
    for (const wrong of ['', '0', '-5', '10.0005']) {
      await submit(wrong);
      expect(page().querySelector('[role=alert]')!.textContent).toContain('above 0');
      expect(page().querySelector('dialog')).toBeNull();
    }

    // In decimal numbers, 1.005 × 1000 is slightly less than 1005.
    await submit('1.005');
    expect(page().querySelector('dialog')!.textContent).toContain('2 rooms');
    expect(page().querySelector('dialog')!.textContent).toContain('1.005 TND');
    http.expectNone('/api/room-types/2/price');
    await click('dialog .danger, dialog .danger-solid');
    const call = http.expectOne({ method: 'PATCH', url: '/api/room-types/2/price' });
    expect(call.request.body).toEqual({ pricePerNightMillimes: 1005 });
    call.flush({ updatedRooms: 2 });
    await flushPrices(1005, 1005);
    expect(rows()[0]).toEqual(['Double', '2 rooms', '1.005 TND']);
    expect(page().querySelector('dialog')).toBeNull();
  });
});
