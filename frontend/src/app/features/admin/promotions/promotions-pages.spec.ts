import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';

const promotion = {
  id: 4,
  name: 'Summer',
  discountType: 'amount',
  discountValue: 20_500,
  startsOn: '2040-07-01',
  endsOn: '2040-07-10',
  rooms: [{ id: 7, number: '201' }],
  roomTypes: [{ id: 3, name: 'Suite' }],
};

describe('Promotion administration', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  beforeEach(() => {
    // jsdom may not implement modal dialogs.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
  });

  async function open(url: string, role = 'admin') {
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
  async function openForm(url: string) {
    await open(url);
    http.expectOne('/api/room-types').flush({
      roomTypes: [
        { id: 2, name: 'Double' },
        { id: 3, name: 'Suite' },
      ],
    });
    http
      .expectOne('/api/rooms')
      .flush({ rooms: [{ id: 7, number: '201', type: { id: 2, name: 'Double' } }] });
    await harness.fixture.whenStable();
  }

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const input = (id: string) => page().querySelector<HTMLInputElement>(`#${id}`)!;
  const type = (id: string, value: string) => {
    input(id).value = value;
    input(id).dispatchEvent(new Event(id === 'discount-type' ? 'change' : 'input'));
  };
  const submit = async () => {
    page()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await harness.fixture.whenStable();
  };
  const errors = () => [...page().querySelectorAll('.error')].map((e) => e.textContent!.trim());

  it.each(['client', 'receptionist'])('keeps a %s out', async (role) => {
    await open('/admin/promotions', role);
    expect(router.url).toBe('/');
  });

  it('lists the promotions and deletes one after a confirmation', async () => {
    await open('/admin/promotions');
    http.expectOne('/api/promotions').flush({ promotions: [promotion] });
    await harness.fixture.whenStable();
    const row = page().querySelector('tbody tr')!.textContent;
    for (const text of ['20.500 TND off', '1 Jul 2040 to 10 Jul 2040', 'Suite rooms, Room 201']) {
      expect(row).toContain(text);
    }
    expect(row).toContain('Upcoming');

    page().querySelector<HTMLElement>('tbody button')!.click();
    await harness.fixture.whenStable();
    http.expectNone({ method: 'DELETE', url: '/api/promotions/4' });
    [...page().querySelectorAll<HTMLElement>('dialog button')].at(-1)!.click();
    http.expectOne({ method: 'DELETE', url: '/api/promotions/4' }).flush(null);
    await harness.fixture.whenStable();
    expect(page().querySelector('tbody')).toBeNull();
  });

  it('refuses an incomplete promotion, then sends the right one', async () => {
    await openForm('/admin/promotions/new');
    type('discount', '100');
    type('starts-on', '2040-07-02');
    type('ends-on', '2040-07-01');
    await submit();
    expect(errors()).toEqual([
      'Name is required.',
      'Enter a whole percentage from 1 to 99.',
      'The last night cannot be before the first one.',
    ]);
    expect(page().textContent).toContain('Choose at least one room or room type.');

    type('name', ' Summer ');
    type('discount', '15');
    type('ends-on', '2040-07-02');
    page().querySelector<HTMLElement>('app-checkbox-group input')!.click();
    await submit();
    const call = http.expectOne({ method: 'POST', url: '/api/promotions' });
    expect(call.request.body).toEqual({
      name: 'Summer',
      discountType: 'percentage',
      discountValue: 15,
      startsOn: '2040-07-02',
      endsOn: '2040-07-02',
      roomIds: [],
      roomTypeIds: [2],
    });
  });

  it('shows an amount in dinars, and forgets it when the type changes', async () => {
    await openForm('/admin/promotions/4/edit');
    http.expectOne('/api/promotions/4').flush({ promotion });
    await harness.fixture.whenStable();
    expect(input('discount').value).toBe('20.5');
    const boxes = [...page().querySelectorAll<HTMLInputElement>('app-checkbox-group input')];
    expect(boxes.map(({ checked }) => checked)).toEqual([false, true, true]);

    await submit();
    const { id, rooms, roomTypes, ...terms } = promotion;
    const call = http.expectOne({ method: 'PUT', url: `/api/promotions/${id}` });
    expect(call.request.body).toEqual({
      ...terms,
      roomIds: [rooms[0].id],
      roomTypeIds: [roomTypes[0].id],
    });
    call.flush({ message: 'Too large.' }, { status: 400, statusText: 'Bad Request' });
    await harness.fixture.whenStable();
    expect(page().querySelector('app-notice')!.textContent).toContain('Too large.');

    type('discount-type', 'percentage');
    await submit();
    expect(errors()).toEqual(['Enter a whole percentage from 1 to 99.']);
    http.expectNone({ method: 'PUT', url: '/api/promotions/4' });
  });
});
