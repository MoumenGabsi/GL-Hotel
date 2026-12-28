import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';

const room = {
  id: 7,
  number: '202',
  type: { id: 2, name: 'Double' },
  capacity: 2,
  description: 'Sea view',
  pricePerNightMillimes: 165_500,
  currentOffer: { name: 'Summer', endsOn: '2040-07-10', priceMillimes: 140_675 },
  amenities: [{ id: 5, name: 'Wi-Fi' }],
  photos: [{ id: 3, url: '/api/rooms/7/photos/3' }],
};

describe('Room administration', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  beforeEach(() => {
    // jsdom may not implement modal dialogs.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
  });

  async function open(url: string, role: string | null = 'admin') {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    harness.fixture.autoDetectChanges();
    const navigation = router.navigateByUrl(url);
    const me = await vi.waitFor(() => http.expectOne('/api/auth/me'));
    if (role) me.flush({ user: { id: 1, nom: 'Test', role } });
    else me.flush({}, { status: 401, statusText: 'Unauthorized' });
    await navigation;
    await harness.fixture.whenStable();
  }

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const click = async (selector: string) => {
    page().querySelector<HTMLElement>(selector)!.click();
    await harness.fixture.whenStable();
  };
  const fill = (id: string, value: string) => {
    const field = page().querySelector<HTMLInputElement>(`#${id}`)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
  };
  const submit = async () => {
    page()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await harness.fixture.whenStable();
  };
  const choose = async (files: File[]) => {
    const input = page().querySelector<HTMLInputElement>('#photos')!;
    Object.defineProperty(input, 'files', { value: files, configurable: true });
    input.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
  };
  const openEdit = async () => {
    await open('/admin/rooms/7/edit');
    http.expectOne('/api/room-types').flush({ roomTypes: [room.type] });
    http.expectOne('/api/rooms/7').flush({ room });
    http.expectOne('/api/amenities').flush({
      amenities: [
        { id: 6, name: 'Sea view', roomCount: 0 },
        { id: 5, name: 'Wi-Fi', roomCount: 1 },
      ],
    });
    await harness.fixture.whenStable();
  };

  it.each([
    ['client', '/'],
    ['receptionist', '/'],
    [null, '/login'],
  ])('keeps a %s out', async (role, destination) => {
    await open('/admin/rooms', role);
    expect(router.url).toBe(destination);
  });

  it('deletes a room only after confirmation', async () => {
    await open('/admin/rooms');
    http.expectOne('/api/rooms').flush({ rooms: [room] });
    await harness.fixture.whenStable();
    expect(page().querySelector('tbody')!.textContent).toContain('165.500 TND');
    expect(page().querySelector('app-price s')!.textContent).toBe('165.500 TND');
    expect(page().querySelector('app-price strong')!.textContent).toBe('140.675 TND');
    expect(page().querySelector('tbody')!.textContent).toContain('Wi-Fi');

    await click('tbody .danger');
    expect(page().querySelector('dialog')!.textContent).toContain('Delete room 202?');
    await click('dialog button:not(.danger)');
    expect(page().querySelector('dialog')).toBeNull();
    http.expectNone('/api/rooms/7');

    await click('tbody .danger');
    await click('dialog .danger');
    http.expectOne({ method: 'DELETE', url: '/api/rooms/7' }).flush(null);
    await harness.fixture.whenStable();
    expect(page().textContent).toContain('There are no rooms yet.');
  });

  it('says why a room cannot be deleted, and keeps it', async () => {
    await open('/admin/rooms');
    http.expectOne('/api/rooms').flush({ rooms: [room] });
    await harness.fixture.whenStable();
    await click('tbody .danger');
    await click('dialog .danger');
    http
      .expectOne('/api/rooms/7')
      .flush({ message: 'Upcoming reservations.' }, { status: 409, statusText: 'Conflict' });
    await harness.fixture.whenStable();
    expect(page().querySelector('dialog [role=alert]')!.textContent).toBe('Upcoming reservations.');
    expect(page().querySelectorAll('tbody tr')).toHaveLength(1);
  });

  it('sends nothing while the form is incomplete', async () => {
    await open('/admin/rooms/new');
    http.expectOne('/api/room-types').flush({ roomTypes: [] });
    await submit();
    expect(page().querySelectorAll('.field .error')).toHaveLength(4);
    http.expectNone('/api/rooms');
  });

  it('shows the room to edit and sends the price in millimes', async () => {
    await openEdit();
    expect(page().querySelector<HTMLInputElement>('#price')!.value).toBe('165.5');
    fill('price', '99.999');
    await submit();
    const call = http.expectOne({ method: 'PATCH', url: '/api/rooms/7' });
    expect(call.request.body).toEqual({
      number: '202',
      typeId: 2,
      capacity: 2,
      description: 'Sea view',
      pricePerNightMillimes: 99_999,
      amenityIds: [5],
    });
    call.flush({ message: 'Already exists.' }, { status: 409, statusText: 'Conflict' });
    await harness.fixture.whenStable();
    expect(page().querySelector('[role=alert]')!.textContent).toBe('Already exists.');
  });

  it('ticks the amenities of the room and sends the new choice', async () => {
    await openEdit();
    const boxes = [...page().querySelectorAll<HTMLInputElement>('app-checkbox-group input')];
    expect(boxes.map(({ checked }) => checked)).toEqual([false, true]);
    boxes.forEach((box) => box.click());
    await submit();
    const call = http.expectOne({ method: 'PATCH', url: '/api/rooms/7' });
    expect(call.request.body.amenityIds).toEqual([6]);
  });

  it('does not create the room twice when its photos fail', async () => {
    await open('/admin/rooms/new');
    http.expectOne('/api/room-types').flush({ roomTypes: [room.type] });
    await harness.fixture.whenStable();
    fill('number', '202');
    fill('capacity', '2');
    fill('price', '165.5');
    const select = page().querySelector<HTMLSelectElement>('#type')!;
    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change'));
    await choose([new File(['x'], 'a.png', { type: 'image/png' })]);

    await submit();
    http.expectOne({ method: 'POST', url: '/api/rooms' }).flush({ room: { ...room, photos: [] } });
    http
      .expectOne('/api/rooms/7/photos')
      .flush({ message: 'Bad photo.' }, { status: 400, statusText: 'Bad Request' });
    await harness.fixture.whenStable();
    expect(page().querySelector('[role=alert]')!.textContent).toContain('The room was saved');

    await submit();
    http.expectOne({ method: 'PATCH', url: '/api/rooms/7' }).flush({ room });
    http.expectOne('/api/rooms/7/photos').flush({ room });
    await vi.waitFor(() => expect(router.url).toBe('/admin/rooms'));
  });

  it('refuses a photo of the wrong type, too large or too many', async () => {
    await openEdit();
    const png = (size = 1) => new File([new Uint8Array(size)], 'a.png', { type: 'image/png' });
    const error = () => page().querySelector('[role=alert]')?.textContent;
    await choose([new File(['x'], 'a.gif', { type: 'image/gif' })]);
    expect(error()).toContain('JPEG, PNG or WebP');
    await choose([png(5 * 1024 * 1024 + 1)]);
    expect(error()).toContain('5 MB');
    await choose(Array.from({ length: 10 }, () => png()));
    expect(error()).toContain('at most 10');
    await choose([png()]);
    expect(error()).toBeUndefined();
  });

  it('deletes a photo after confirmation', async () => {
    await openEdit();
    await click('.photos .danger');
    await click('dialog .danger');
    http.expectOne({ method: 'DELETE', url: '/api/rooms/7/photos/3' }).flush(null);
    await harness.fixture.whenStable();
    expect(page().querySelector('.photos')).toBeNull();
  });
});
