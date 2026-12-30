import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';

const quote = {
  room: { id: 7, number: '201', type: { id: 2, name: 'Double' } },
  checkIn: '2040-02-28',
  checkOut: '2040-03-01',
  guests: 2,
  nights: [
    { night: '2040-02-28', basePriceMillimes: 150_000, priceMillimes: 135_000 },
    { night: '2040-02-29', basePriceMillimes: 150_000, priceMillimes: 150_000 },
  ],
  totalMillimes: 285_000,
  usualTotalMillimes: 300_000,
  changeableUntil: '2040-02-25T23:00:00.000Z',
};
const reservation = {
  ...quote,
  id: 3,
  number: 'DL-TEST2345',
  status: 'confirmed',
  canChange: true,
};
const option = (id: number, number: string, totalMillimes: number) => ({
  id,
  number,
  type: { id: 2, name: 'Double' },
  capacity: 2,
  stay: { totalMillimes, usualTotalMillimes: 300_000 },
});
const QUERY = 'checkIn=2040-02-28&checkOut=2040-03-01&guests=2';
const QUOTE = `/api/reservations/quote?roomId=7&${QUERY}`;

describe('Reservation pages', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  async function open(url: string, role = 'client') {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    harness.fixture.autoDetectChanges();
    const navigation = router.navigateByUrl(url);
    const me = await vi.waitFor(() => http.expectOne('/api/auth/me'));
    me.flush({ user: { id: 1, nom: 'Test', role } });
    await navigation;
    await harness.fixture.whenStable();
  }

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const flush = async (url: string, body: object) => {
    (await vi.waitFor(() => http.expectOne(url))).flush(body);
    await harness.fixture.whenStable();
  };
  const click = async (selector: string) => {
    page().querySelector<HTMLElement>(selector)!.click();
    await harness.fixture.whenStable();
  };

  it('are closed to the staff', async () => {
    await open(`/book/7?${QUERY}`, 'receptionist');
    expect(router.url).toBe('/');
  });

  it('show each night and the total, then book at that price', async () => {
    await open(`/book/7?${QUERY}`);
    await flush(QUOTE, { quote });
    expect(page().querySelectorAll('tbody tr')).toHaveLength(2);
    expect(page().querySelector('.total')!.textContent).toContain('Total for 2 nights');
    expect(page().querySelector('.total strong')!.textContent).toBe('285.000 TND');
    // In the hotel's time.
    expect(page().querySelector('.terms')!.textContent).toContain('until 26 Feb 2040, 00:00');

    await click('.confirm');
    const { request } = http.expectOne('/api/reservations');
    expect(request.body).toEqual({
      roomId: 7,
      checkIn: '2040-02-28',
      checkOut: '2040-03-01',
      guests: 2,
      expectedTotalMillimes: 285_000,
    });
  });

  it('go to the reservation once it is booked', async () => {
    await open(`/book/7?${QUERY}`);
    await flush(QUOTE, { quote });
    await click('.confirm');
    await flush('/api/reservations', { reservation });
    await flush('/api/reservations/3', { reservation });
    expect(router.url).toBe('/reservations/3');
    expect(page().textContent).toContain('Your reservation is confirmed.');
    expect(page().querySelector('h1')!.textContent).toContain('DL-TEST2345');
  });

  it('show the new price when it changed in the meantime', async () => {
    await open(`/book/7?${QUERY}`);
    await flush(QUOTE, { quote });
    await click('.confirm');
    http
      .expectOne('/api/reservations')
      .flush({ message: 'The price has changed.' }, { status: 409, statusText: 'Conflict' });
    await flush(QUOTE, { quote: { ...quote, totalMillimes: 300_000 } });
    expect(page().querySelector('app-notice')!.textContent).toContain('The price has changed.');
    expect(page().querySelector('.total')!.textContent).toContain('300.000 TND');
  });

  it('cancel a reservation after asking', async () => {
    await open('/reservations/3');
    await flush('/api/reservations/3', { reservation });
    await click('.cancel');
    http.expectNone('/api/reservations/3/cancel');
    await click('app-confirm-dialog button.solid');
    await flush('/api/reservations/3/cancel', {
      reservation: { ...reservation, status: 'cancelled', canChange: false },
    });
    expect(page().textContent).toContain('Your reservation is cancelled.');
    expect(page().querySelector('app-badge')!.textContent).toBe('Cancelled');
    expect(page().querySelector('.cancel')).toBeNull();
    expect(page().querySelector('img.qr')).toBeNull();
  });

  it('show the QR code while the client is expected', async () => {
    await open('/reservations/3');
    await flush('/api/reservations/3', { reservation });
    expect(page().querySelector('img.qr')!.getAttribute('src')).toBe('/api/reservations/3/qr-code');
  });

  it('offer nothing to change once it is too late', async () => {
    await open('/reservations/3');
    await flush('/api/reservations/3', { reservation: { ...reservation, canChange: false } });
    expect(page().textContent).toContain('can no longer be changed or cancelled');
    expect(page().querySelector('app-panel a, app-panel button')).toBeNull();
  });

  it('move a reservation to another room at the new total', async () => {
    await open('/reservations/3/edit');
    await flush('/api/reservations/3', { reservation });
    await flush(`/api/reservations/3/options?${QUERY}`, {
      rooms: [option(7, '201', 285_000), option(8, '202', 330_000)],
    });
    // Its own room on its own dates cannot be chosen.
    expect(page().querySelectorAll('.choose')).toHaveLength(1);
    await click('.choose');
    expect(page().querySelector('app-confirm-dialog')!.textContent).toContain(
      '330.000 TND instead of 285.000 TND',
    );
    await click('app-confirm-dialog button.solid');
    const { request } = http.expectOne('/api/reservations/3');
    expect(request.method).toBe('PUT');
    expect(request.body).toEqual({
      roomId: 8,
      checkIn: '2040-02-28',
      checkOut: '2040-03-01',
      guests: 2,
      expectedTotalMillimes: 330_000,
    });
  });

  it('show the rooms again when the chosen one was taken', async () => {
    await open('/reservations/3/edit');
    await flush('/api/reservations/3', { reservation });
    const OPTIONS = `/api/reservations/3/options?${QUERY}`;
    await flush(OPTIONS, { rooms: [option(8, '202', 330_000)] });
    await click('.choose');
    await click('app-confirm-dialog button.solid');
    http
      .expectOne('/api/reservations/3')
      .flush({ message: 'No longer available.' }, { status: 409, statusText: 'Conflict' });
    await flush(OPTIONS, { rooms: [] });
    expect(page().querySelector('app-confirm-dialog')).toBeNull();
    expect(page().textContent).toContain('No longer available.');
    expect(page().textContent).toContain('No room is available for this stay.');
  });

  it('list the reservations by group, with links to change those that can be', async () => {
    await open('/reservations');
    await flush('/api/reservations', {
      upcoming: [reservation, { ...reservation, id: 4, status: 'checked_in', canChange: false }],
      past: [],
      cancelled: [{ ...reservation, id: 5, status: 'cancelled', canChange: false }],
    });
    const group = (id: string) => page().querySelector(`#${id}`)!;
    const links = (id: string) =>
      [...group(id).querySelectorAll('.actions a')].map((link) => link.getAttribute('href'));
    expect(links('upcoming')).toEqual([
      '/reservations/3',
      '/reservations/3/edit',
      '/reservations/4',
    ]);
    expect(group('past').textContent).toContain('No past stay.');
    expect(links('cancelled')).toEqual(['/reservations/5']);
    const row = group('upcoming').querySelector('tbody tr')!.textContent;
    for (const part of [
      'DL-TEST2345',
      '28 Feb 2040 to 1 Mar 2040',
      'Double, room 201',
      'Confirmed',
      '285.000 TND',
    ]) {
      expect(row).toContain(part);
    }
  });

  it('say when there is no reservation at all', async () => {
    await open('/reservations');
    await flush('/api/reservations', { upcoming: [], past: [], cancelled: [] });
    expect(page().textContent).toContain('You have no reservations yet.');
  });

  it('say so when the room is taken', async () => {
    await open(`/book/7?${QUERY}`);
    http
      .expectOne(QUOTE)
      .flush({ message: 'No longer available.' }, { status: 409, statusText: 'Conflict' });
    await harness.fixture.whenStable();
    expect(page().textContent).toContain('No longer available.');
    expect(page().querySelector('.confirm')).toBeNull();
    expect(page().querySelector<HTMLAnchorElement>('a[appButton]')!.getAttribute('href')).toBe(
      `/rooms?${QUERY}`,
    );
  });
});
