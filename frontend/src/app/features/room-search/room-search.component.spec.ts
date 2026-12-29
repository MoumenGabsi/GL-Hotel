import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';

const room = {
  id: 7,
  number: '201',
  type: { id: 2, name: 'Double' },
  capacity: 2,
  description: '',
  pricePerNightMillimes: 150_000,
  amenities: [{ id: 5, name: 'Wi-Fi' }],
  photos: [],
  stay: { totalMillimes: 405_000, usualTotalMillimes: 450_000 },
};
const URL = '/rooms?checkIn=2040-02-27&checkOut=2040-03-01&guests=2';
const REQUEST = '/api/availability?checkIn=2040-02-27&checkOut=2040-03-01&guests=2';

describe('Room search page', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  async function open(url: string, loggedIn = true) {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    harness.fixture.autoDetectChanges();
    const navigation = router.navigateByUrl(url);
    const me = await vi.waitFor(() => http.expectOne('/api/auth/me'));
    if (loggedIn) me.flush({ user: { id: 1, nom: 'Test', role: 'client' } });
    else me.flush({}, { status: 401, statusText: 'Unauthorized' });
    await navigation;
    await harness.fixture.whenStable();
  }

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const input = (id: string) => page().querySelector<HTMLInputElement>(`#${id}`)!;
  const submit = async (checkIn: string, checkOut: string, guests: string) => {
    for (const [id, value] of [
      ['check-in', checkIn],
      ['check-out', checkOut],
      ['guests', guests],
    ]) {
      input(id).value = value;
      input(id).dispatchEvent(new Event('input'));
    }
    page()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await harness.fixture.whenStable();
  };
  const errors = () => [...page().querySelectorAll('.error')].map((e) => e.textContent!.trim());
  const flush = async (url: string, rooms: object[]) => {
    (await vi.waitFor(() => http.expectOne(url))).flush({ rooms });
    await harness.fixture.whenStable();
  };

  it('sends a visitor to the login page', async () => {
    await open('/rooms', false);
    expect(router.url).toBe('/login');
  });

  it('refuses impossible stays without asking the server', async () => {
    await open('/rooms');
    await submit('', '', '0');
    expect(errors()).toEqual([
      'Arrival is required.',
      'Departure is required.',
      'Enter a whole number from 1 to 100.',
    ]);
    await submit('2020-01-01', '2020-01-02', '1');
    expect(errors()).toEqual(['Arrival cannot be in the past.']);
    await submit('2040-01-02', '2040-01-02', '1');
    expect(errors()).toEqual(['Departure must be after arrival.']);
    await submit('2040-01-01', '2040-02-01', '1');
    expect(errors()).toEqual(['A stay can last at most 30 nights.']);
    http.verify();
  });

  it('shows the free rooms with the usual and reduced totals', async () => {
    await open('/rooms');
    await submit('2040-02-27', '2040-03-01', '2');
    await flush(REQUEST, [room]);
    expect(router.url).toBe(URL);
    expect(page().querySelector('.summary')!.textContent).toBe(
      '1 room available, 27 Feb 2040 to 1 Mar 2040',
    );
    const text = page().querySelector('.rooms li')!.textContent;
    // 2040 is a leap year: the 27th, 28th and 29th.
    for (const part of ['Double, room 201', 'Up to 2 guests', 'Wi-Fi', 'for 3 nights']) {
      expect(text).toContain(part);
    }
    expect(page().querySelector('.book')!.getAttribute('href')).toBe(
      '/book/7?checkIn=2040-02-27&checkOut=2040-03-01&guests=2',
    );
    expect(page().querySelector('app-price s')!.textContent).toBe('450.000 TND');
    expect(page().querySelector('app-price strong')!.textContent).toBe('405.000 TND');
  });

  it('repeats the search of the URL, and says when nothing is free', async () => {
    await open(URL);
    expect(input('check-in').value).toBe('2040-02-27');
    expect(input('guests').value).toBe('2');
    await flush(REQUEST, []);
    expect(page().textContent).toContain('No room is available for this stay.');
  });

  describe('filters', () => {
    const FILTERED = `${URL}&minPrice=100.5&maxPrice=200&type=2&amenity=5&amenity=6`;
    const FILTERED_REQUEST =
      `${REQUEST}&minPriceMillimes=100500&maxPriceMillimes=200000` +
      '&typeId=2&amenityIds=5&amenityIds=6';
    const options = async () => {
      http.expectOne('/api/room-types').flush({ roomTypes: [{ id: 2, name: 'Double' }] });
      http.expectOne('/api/amenities').flush({
        amenities: [
          { id: 5, name: 'Wi-Fi', roomCount: 1 },
          { id: 6, name: 'TV', roomCount: 1 },
        ],
      });
      await harness.fixture.whenStable();
    };
    const type = (id: string, value: string) => {
      input(id).value = value;
      input(id).dispatchEvent(new Event('input'));
    };
    const click = async (selector: string) => {
      page().querySelector<HTMLElement>(selector)!.click();
      await harness.fixture.whenStable();
    };
    const boxes = () => [
      ...page().querySelectorAll<HTMLInputElement>('.filters input[type=checkbox]'),
    ];

    it('appear with the first search, and combine', async () => {
      await open('/rooms');
      expect(page().querySelector('.filters')).toBeNull();
      await submit('2040-02-27', '2040-03-01', '2');
      await flush(REQUEST, [room]);
      await options();
      expect(page().querySelector('.total')!.textContent).toContain('135.000 TND per night');

      type('min-price', '100.5');
      type('max-price', '200');
      const select = page().querySelector<HTMLSelectElement>('#type')!;
      select.selectedIndex = 1;
      select.dispatchEvent(new Event('change'));
      for (const box of boxes()) box.click();
      await click('.filters button[type=submit]');
      await flush(FILTERED_REQUEST, []);
      expect(router.url).toBe(FILTERED);
      expect(page().textContent).toContain('No available room matches your filters.');
    });

    it('come back from the URL, stay with new dates, and reset', async () => {
      await open(FILTERED);
      await flush(FILTERED_REQUEST, [room]);
      await options();
      expect(input('min-price').value).toBe('100.5');
      expect(page().querySelector<HTMLSelectElement>('#type')!.selectedIndex).toBe(1);
      expect(boxes().map(({ checked }) => checked)).toEqual([true, true]);

      await submit('2040-02-27', '2040-03-02', '2');
      await flush(FILTERED_REQUEST.replace('03-01', '03-02'), [room]);

      await click('.reset');
      await flush(REQUEST.replace('03-01', '03-02'), [room]);
      expect(router.url).toBe(URL.replace('03-01', '03-02'));
      expect(input('min-price').value).toBe('');
      expect(boxes().map(({ checked }) => checked)).toEqual([false, false]);
    });

    it('refuse impossible prices without asking the server', async () => {
      await open(URL);
      await flush(REQUEST, [room]);
      await options();
      type('min-price', '200');
      type('max-price', '100');
      await click('.filters button[type=submit]');
      expect(errors()).toEqual(['The highest price cannot be below the lowest.']);
      type('min-price', '-1');
      type('max-price', '1.2345');
      await click('.filters button[type=submit]');
      expect(errors()).toHaveLength(2);
      http.verify();
    });
  });

  it('can search again after an error, even the same dates', async () => {
    await open(URL);
    http.expectOne(REQUEST).flush({ message: 'Oops.' }, { status: 400, statusText: 'Bad Request' });
    await harness.fixture.whenStable();
    expect(page().querySelector('app-notice')!.textContent).toContain('Oops.');
    await submit('2040-02-27', '2040-03-01', '2');
    await flush(REQUEST, [room]);
    expect(page().querySelector('app-notice')).toBeNull();
    expect(page().querySelectorAll('.rooms li')).toHaveLength(1);
  });
});
