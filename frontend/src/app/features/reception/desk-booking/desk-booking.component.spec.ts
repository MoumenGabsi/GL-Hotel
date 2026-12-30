import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DeskBookingComponent } from './desk-booking.component';

const room = {
  id: 7,
  number: '201',
  type: { id: 2, name: 'Double' },
  capacity: 2,
  stay: { totalMillimes: 270_000, usualTotalMillimes: 300_000 },
};
const quote = {
  room,
  checkIn: '2040-02-01',
  checkOut: '2040-02-03',
  guests: 2,
  nights: [],
  totalMillimes: 270_000,
  usualTotalMillimes: 300_000,
};
const STAY = 'checkIn=2040-02-01&checkOut=2040-02-03&guests=2';

describe('Desk booking page', () => {
  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(DeskBookingComponent);
    fixture.autoDetectChanges();
    const http = TestBed.inject(HttpTestingController);
    const page = fixture.nativeElement as HTMLElement;
    const type = (id: string, value: string) => {
      const input = page.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const press = async (label: string) => {
      [...page.querySelectorAll<HTMLElement>('button, label.radio')]
        .find(({ textContent }) => textContent!.includes(label))!
        .click();
      await fixture.whenStable();
    };
    const flush = async (url: string, body: object) => {
      http.expectOne(url).flush(body);
      await fixture.whenStable();
    };
    /** Up to the quote on screen. */
    const reachQuote = async () => {
      type('check-in', '2040-02-01');
      type('check-out', '2040-02-03');
      type('guests', '2');
      await press('Search available rooms');
      await flush(`/api/availability?${STAY}`, { rooms: [room] });
      await press('Select');
      await flush(`/api/reception/reservations/quote?roomId=7&${STAY}`, { quote });
    };
    return { http, page, type, press, flush, reachQuote, fixture };
  }

  it('books for a guest the stay that was quoted, even if the form changed since', async () => {
    const { http, page, type, press, reachQuote, fixture } = await setup();
    await press('Guest (name + phone)');
    type('guest-name', 'Walk-in');
    type('guest-phone', '+216 20 000 009');
    await reachQuote();
    expect(page.querySelector('.quote')!.textContent).toContain('1 Feb 2040 to 3 Feb 2040');
    type('check-in', '2040-02-02');
    type('check-out', '2040-02-04');
    await press('Confirm reservation');
    const booking = http.expectOne('/api/reception/reservations');
    expect(booking.request.body).toEqual({
      roomId: 7,
      checkIn: '2040-02-01',
      checkOut: '2040-02-03',
      guests: 2,
      expectedTotalMillimes: 270_000,
      source: 'on_site',
      guestName: 'Walk-in',
      guestPhone: '+216 20 000 009',
    });
    booking.flush({ reservation: { number: 'DL-TEST2345' } });
    await fixture.whenStable();
    expect(page.textContent).toContain('Reservation DL-TEST2345 confirmed');
    expect(page.querySelector<HTMLInputElement>('#guest-name')!.value).toBe('');
  });

  it('books by phone for an existing client', async () => {
    const { http, page, type, press, flush, reachQuote } = await setup();
    await press('By phone');
    type('client-query', 'ali');
    await press('Search');
    await flush('/api/reception/clients?query=ali', {
      clients: [{ id: 42, nom: 'Alice', email: 'alice@g-hotel.test', telephone: '20 000 001' }],
    });
    expect(page.querySelector('.client')!.textContent).toContain('alice@g-hotel.test · 20 000 001');
    await reachQuote();
    await press('Confirm reservation');
    expect(page.textContent).toContain('Select an existing client');
    http.expectNone('/api/reception/reservations');
    await press('Alice');
    await press('Confirm reservation');
    const { body } = http.expectOne('/api/reception/reservations').request;
    expect(body).toMatchObject({ userId: 42, source: 'phone' });
    expect(body).not.toHaveProperty('guestName');
  });

  it('says why a booking was refused, and prices the stay again', async () => {
    const { http, page, type, press, flush, reachQuote, fixture } = await setup();
    await press('Guest (name + phone)');
    type('guest-name', 'Walk-in');
    type('guest-phone', '+216 20 000 009');
    await reachQuote();
    await press('Confirm reservation');
    http
      .expectOne('/api/reception/reservations')
      .flush({ message: 'The price has changed.' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    await flush(`/api/reception/reservations/quote?roomId=7&${STAY}`, {
      quote: { ...quote, totalMillimes: 300_000 },
    });
    expect(page.querySelector('app-notice')!.textContent).toContain('The price has changed.');
    expect(page.querySelector('.total')!.textContent).toContain('300.000 TND');
  });
});
