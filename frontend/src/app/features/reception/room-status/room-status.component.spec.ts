import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';

const type = { id: 1, name: 'Simple' };
const rooms = [
  { id: 1, number: '101', type, status: 'free' },
  { id: 2, number: '102', type, status: 'to_clean' },
  { id: 3, number: '201', type, status: 'occupied' },
];

describe('Room status page', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  async function open(role: string) {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    harness.fixture.autoDetectChanges();
    const navigation = router.navigateByUrl('/reception/rooms');
    const me = await vi.waitFor(() => http.expectOne('/api/auth/me'));
    me.flush({ user: { id: 1, nom: 'Test', role } });
    await navigation;
    await harness.fixture.whenStable();
  }
  async function flushRooms(list: object[] = rooms) {
    http.expectOne('/api/room-statuses').flush({ rooms: list });
    await harness.fixture.whenStable();
  }

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const texts = (selector: string) =>
    [...page().querySelectorAll(selector)].map((e) => e.textContent!.trim());
  const button = (label: string) =>
    page().querySelector<HTMLElement>(`button[aria-label="${label}"]`);
  const markClean = async () => {
    button('Mark room 102 as clean')!.click();
    await harness.fixture.whenStable();
    return http.expectOne({ method: 'POST', url: '/api/room-statuses/2/clean' });
  };

  it('keeps a client out', async () => {
    await open('client');
    expect(router.url).toBe('/');
    http.expectNone('/api/room-statuses');
  });

  it.each(['receptionist', 'admin'])('shows every room to a %s', async (role) => {
    await open(role);
    await flushRooms();
    expect(texts('app-badge')).toEqual(['Free', 'To clean', 'Occupied']);
    expect(texts('.counts dd')).toEqual(['1', '1', '1']);
    // An occupied room only changes with a check-out.
    expect(texts('tbody tr:nth-child(1) button')).toEqual(['Needs cleaning']);
    expect(texts('tbody tr:nth-child(2) button')).toEqual(['Mark as clean']);
    expect(texts('tbody tr:nth-child(3) button')).toEqual([]);
  });

  it('frees a cleaned room', async () => {
    await open('receptionist');
    await flushRooms();
    (await markClean()).flush({ room: { ...rooms[1], status: 'free' } });
    await harness.fixture.whenStable();
    expect(texts('app-badge')).toEqual(['Free', 'Free', 'Occupied']);
    expect(texts('.counts dd')).toEqual(['2', '1', '0']);
    expect(button('Mark room 102 as clean')).toBeNull();
    expect(page().querySelector('app-notice')!.textContent).toContain('Room 102 is now free.');
  });

  it('sends a free room back to cleaning', async () => {
    await open('receptionist');
    await flushRooms();
    button('Send room 101 back to cleaning')!.click();
    http
      .expectOne({ method: 'POST', url: '/api/room-statuses/1/to-clean' })
      .flush({ room: { ...rooms[0], status: 'to_clean' } });
    await harness.fixture.whenStable();
    expect(texts('app-badge')).toEqual(['To clean', 'To clean', 'Occupied']);
    expect(page().querySelector('app-notice')!.textContent).toContain('waiting to be cleaned');
  });

  it('shows the real state when a colleague was faster', async () => {
    await open('receptionist');
    await flushRooms();
    (await markClean()).flush(
      { message: 'Room 102 is free.' },
      { status: 409, statusText: 'Conflict' },
    );
    await flushRooms([rooms[0], { ...rooms[1], status: 'occupied' }, rooms[2]]);
    expect(texts('app-badge')).toEqual(['Free', 'Occupied', 'Occupied']);
    expect(page().querySelector('app-notice')!.textContent).toContain('Room 102 is free.');
  });
});
