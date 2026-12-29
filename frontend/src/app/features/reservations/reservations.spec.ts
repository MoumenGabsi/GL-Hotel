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
};
const reservation = { ...quote, id: 3, number: 'DL-TEST2345', status: 'confirmed' };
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
