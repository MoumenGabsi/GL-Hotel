import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Invoice, ReceptionReservation } from '../../core/models/reception.model';
import { InvoiceComponent } from './invoice/invoice.component';
import { ReceptionReservationComponent } from './reservation/reception-reservation.component';
import { ReceptionListComponent } from './reservations/reception-list.component';
import { addDays, hotelToday } from '../../shared/hotel-date';
import { ScanComponent } from './scan/scan.component';
import { TodayComponent } from './today/today.component';

const URL = '/api/reception/reservations';
const room = { id: 7, number: '201', type: { id: 2, name: 'Double' } };
const customer = { name: 'Walk-in', phone: '+216 20 000 009', email: null };
const reservation: ReceptionReservation = {
  id: 5,
  number: 'DL-TEST2345',
  status: 'confirmed',
  source: 'on_site',
  customer,
  room,
  checkIn: '2040-02-01',
  checkOut: '2040-02-02',
  guests: 1,
  nights: [{ night: '2040-02-01', basePriceMillimes: 120_000, priceMillimes: 107_000 }],
  totalMillimes: 107_000,
  usualTotalMillimes: 120_000,
  checkedInAt: null,
  checkedOutAt: null,
};
const invoice: Invoice = {
  number: 'INV-2040-00001',
  issuedAt: '2040-01-01T10:00:00Z',
  reservationNumber: reservation.number,
  customer,
  room,
  checkIn: '2040-02-01',
  checkOut: '2040-02-02',
  guests: 1,
  nights: [{ ...reservation.nights[0], promotion: 'Winter' }],
  usualTotalMillimes: 120_000,
  discountMillimes: 13_000,
  subtotalMillimes: 100_000,
  taxPercent: 7,
  taxMillimes: 7_000,
  totalMillimes: 107_000,
  paidMillimes: 0,
  remainingMillimes: 107_000,
  status: 'unpaid',
  payments: [],
};
const partlyPaid: Invoice = {
  ...invoice,
  paidMillimes: 50_500,
  remainingMillimes: 56_500,
  status: 'partial',
  payments: [
    {
      id: 1,
      method: 'cash',
      amountMillimes: 50_500,
      paidAt: '2040-01-02T10:00:00Z',
      receivedBy: 'Reception',
    },
  ],
};

describe('Reservations at the reception', () => {
  beforeAll(() => {
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
  });

  async function setup(path: string) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'reception/today', component: TodayComponent },
          { path: 'reception/scan/:token', component: ScanComponent },
          { path: 'reception/reservations', component: ReceptionListComponent },
          { path: 'reception/reservations/:id', component: ReceptionReservationComponent },
          { path: 'reception/reservations/:id/invoice', component: InvoiceComponent },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create(path);
    const http = TestBed.inject(HttpTestingController);
    const page = harness.routeNativeElement!;
    const settle = () => harness.fixture.whenStable();
    const load = async (bill: Invoice | null, found = reservation) => {
      http.expectOne(`${URL}/5`).flush({ reservation: found });
      http.expectOne(`${URL}/5/invoice`).flush({ invoice: bill });
      await settle();
      harness.detectChanges();
    };
    const click = async (selector: string) => {
      page.querySelector<HTMLElement>(selector)!.click();
      await settle();
      harness.detectChanges();
    };
    const type = (selector: string, value: string) => {
      const control = page.querySelector<HTMLInputElement>(selector)!;
      control.value = value;
      control.dispatchEvent(new Event(control.tagName === 'SELECT' ? 'change' : 'input'));
    };
    return { harness, http, page, settle, load, click, type };
  }

  it('finds reservations, with the search kept in the address', async () => {
    const { harness, http, page, settle, click, type } = await setup('/reception/reservations');
    http.expectNone(() => true);
    type('#query', ' walk ');
    await click('form button');
    http.expectOne(`${URL}?query=walk`).flush({ reservations: [reservation] });
    await settle();
    harness.detectChanges();
    expect(page.querySelector('tbody')!.textContent).toContain('DL-TEST2345');
    expect(page.querySelector('tbody a')!.getAttribute('href')).toBe('/reception/reservations/5');
  });

  it('opens the reservation of a code typed by a scanner in the search', async () => {
    const { http, settle, click, type } = await setup('/reception/reservations');
    type('#query', 'http://localhost:4200/reception/scan/abc_-1');
    await click('form button');
    http.expectOne('/api/reception/scan/abc_-1').flush({ reservationId: 5 });
    await settle();
    expect(TestBed.inject(Router).url).toBe('/reception/reservations/5');
  });

  it('says so when a code matches nothing', async () => {
    const { harness, http, page, settle } = await setup('/reception/scan/unknown');
    http
      .expectOne('/api/reception/scan/unknown')
      .flush(
        { message: 'This QR code matches no reservation.' },
        { status: 404, statusText: 'Not Found' },
      );
    await settle();
    harness.detectChanges();
    expect(page.querySelector('app-notice')!.textContent).toContain('matches no reservation');
  });

  it('checks a guest in on the arrival day, not before', async () => {
    const early = await setup('/reception/reservations/5');
    await early.load(null, { ...reservation, checkIn: addDays(hotelToday(), 1) });
    expect(early.page.querySelector('.check-in')).toBeNull();
    expect(early.page.textContent).toContain('The check-in opens on');
    TestBed.resetTestingModule();

    const { harness, http, page, settle, load, click } = await setup('/reception/reservations/5');
    const arriving = { ...reservation, checkIn: hotelToday(), checkOut: addDays(hotelToday(), 1) };
    await load(null, arriving);
    await click('.check-in');
    http.expectNone(`${URL}/5/check-in`);
    await click('app-confirm-dialog button.solid');
    http.expectOne(`${URL}/5/check-in`).flush({
      reservation: { ...arriving, status: 'checked_in', checkedInAt: '2040-02-01T14:00:00Z' },
    });
    await settle();
    harness.detectChanges();
    expect(page.textContent).toContain('Room 201 is now occupied.');
    expect(page.querySelector('.check-in')).toBeNull();
    // Nothing is paid yet.
    expect(page.querySelector('.check-out')).toBeNull();
    expect(page.textContent).toContain('once the invoice below is fully paid');
  });

  it('checks a guest out once everything is paid', async () => {
    const { harness, http, page, settle, load, click } = await setup('/reception/reservations/5');
    await load({ ...invoice, status: 'paid' }, { ...reservation, status: 'checked_in' });
    await click('.check-out');
    await click('app-confirm-dialog button.solid');
    http
      .expectOne(`${URL}/5/check-out`)
      .flush({ reservation: { ...reservation, status: 'checked_out' } });
    await settle();
    harness.detectChanges();
    expect(page.textContent).toContain('Room 201 is waiting to be cleaned.');
    expect(page.querySelector('.check-out')).toBeNull();
  });

  it('lists the arrivals and departures of the day', async () => {
    const { harness, http, page, settle } = await setup('/reception/today');
    http.expectOne('/api/reception/today').flush({
      date: '2040-02-01',
      arrivals: [{ ...reservation, payment: null }],
      departures: [{ ...reservation, id: 6, status: 'checked_out', payment: 'paid' }],
    });
    await settle();
    harness.detectChanges();
    const row = (group: string) => page.querySelector(`#${group} tbody tr`)!.textContent!;
    expect(row('arrivals')).toContain('Check in');
    expect(row('arrivals')).toContain('No invoice');
    expect(row('departures')).toContain('Paid');
    expect(row('departures')).toContain('Open');
  });

  it('creates the invoice once confirmed', async () => {
    const { harness, http, page, settle, load, click } = await setup('/reception/reservations/5');
    await load(null);
    expect(page.querySelector('form.payment')).toBeNull();
    await click('.issue');
    http.expectNone(`${URL}/5/invoice`);
    await click('app-confirm-dialog button.solid');
    const request = http.expectOne(`${URL}/5/invoice`);
    expect(request.request.method).toBe('POST');
    request.flush({ invoice });
    await settle();
    harness.detectChanges();
    expect(page.querySelector('.billing')!.textContent).toContain('INV-2040-00001');
    expect(page.querySelector('.billing')!.textContent).toContain('Unpaid');
  });

  it('records a partial payment in millimes, then offers what is left', async () => {
    const { harness, http, page, settle, load, click, type } = await setup(
      '/reception/reservations/5',
    );
    await load(invoice);
    await click('.pay');
    expect(page.textContent).toContain('Choose how the customer pays.');
    http.expectNone(`${URL}/5/payments`);
    type('#method', 'cash');
    type('#amount', '50.5');
    await click('.pay');
    const pending = http.expectOne(`${URL}/5/payments`);
    expect(pending.request.body).toEqual({
      method: 'cash',
      amountMillimes: 50_500,
      expectedRemainingMillimes: 107_000,
    });
    pending.flush({ invoice: partlyPaid });
    await settle();
    harness.detectChanges();
    expect(page.textContent).toContain('Partly paid');
    expect(page.querySelector('.remaining')!.textContent).toBe('56.500 TND');
    expect(page.querySelector<HTMLInputElement>('#amount')!.value).toBe('56.5');
    expect(page.querySelector<HTMLSelectElement>('#method')!.value).toBe('');
  });

  it('shows why a payment was refused, with the invoice as it is now', async () => {
    const { http, page, load, click, type } = await setup('/reception/reservations/5');
    await load(invoice);
    type('#method', 'card');
    await click('.pay');
    http
      .expectOne(`${URL}/5/payments`)
      .flush({ message: 'Another payment.' }, { status: 409, statusText: 'Conflict' });
    await load(partlyPaid);
    expect(page.querySelector('app-notice')!.textContent).toContain('Another payment.');
    expect(page.querySelector('.remaining')!.textContent).toBe('56.500 TND');
  });

  it('offers nothing more to pay on a paid invoice, nor any invoice once cancelled', async () => {
    const { page, load } = await setup('/reception/reservations/5');
    await load({ ...invoice, paidMillimes: 107_000, remainingMillimes: 0, status: 'paid' });
    expect(page.querySelector('form.payment')).toBeNull();
    TestBed.resetTestingModule();
    const cancelled = await setup('/reception/reservations/5');
    await cancelled.load(null, { ...reservation, status: 'cancelled' });
    expect(cancelled.page.querySelector('.issue')).toBeNull();
  });

  it('details the invoice to print', async () => {
    const { harness, http, page, settle } = await setup('/reception/reservations/5/invoice');
    http.expectOne(`${URL}/5/invoice`).flush({ invoice: partlyPaid });
    await settle();
    harness.detectChanges();
    // A space between the cells, as on screen.
    for (const cell of page.querySelectorAll('th, td')) cell.append(' ');
    const text = page.querySelector('article')!.textContent!.replace(/\s+/g, ' ');
    for (const part of [
      'Invoice INV-2040-00001',
      'Winter, -13.000 TND',
      'Total before tax 100.000 TND',
      'VAT (7%) 7.000 TND',
      'Total, tax included 107.000 TND',
      '-50.500 TND',
      'Left to pay (partly paid) 56.500 TND',
    ]) {
      expect(text).toContain(part);
    }
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    page.querySelector<HTMLElement>('app-page-header button')!.click();
    expect(print).toHaveBeenCalledOnce();
    print.mockRestore();
  });
});
