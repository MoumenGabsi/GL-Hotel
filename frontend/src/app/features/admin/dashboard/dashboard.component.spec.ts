import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { hotelToday } from '../../../shared/hotel-date';
import { DashboardComponent } from './dashboard.component';

const figures = {
  today: { occupiedNights: 2, availableNights: 5, percent: 40 },
  from: '2026-02-01',
  to: '2026-02-28',
  occupancy: { occupiedNights: 14, availableNights: 112, percent: 12.5 },
  revenueMillimes: 1_250_500,
  arrivals: 7,
  departures: 6,
  cancellations: 3,
};

describe('Dashboard', () => {
  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.autoDetectChanges();
    const http = TestBed.inject(HttpTestingController);
    const today = hotelToday();
    const first = http.expectOne(`/api/dashboard?from=${today.slice(0, 7)}-01&to=${today}`);
    return { fixture, http, first, page: fixture.nativeElement as HTMLElement };
  }

  it('shows the figures of this month, then of the period chosen', async () => {
    const { fixture, http, first, page } = await setup();
    first.flush(figures);
    await fixture.whenStable();
    expect(page.querySelector('.today')!.textContent).toContain('40%');
    const values = [...page.querySelectorAll('.period dd:not(.detail)')].map(
      ({ textContent }) => textContent,
    );
    expect(values).toEqual(['12.5%', '1250.500 TND', '7', '6', '3']);

    const from = page.querySelector<HTMLInputElement>('#from')!;
    from.value = '2026-01-15';
    from.dispatchEvent(new Event('input'));
    page.querySelector<HTMLElement>('form button')!.click();
    http.expectOne(`/api/dashboard?from=2026-01-15&to=${hotelToday()}`);
  });

  it('explains a refused period', async () => {
    const { fixture, first, page } = await setup();
    first.flush(
      { message: 'The period must end after it starts.' },
      { status: 400, statusText: 'Bad Request' },
    );
    await fixture.whenStable();
    expect(page.querySelector('app-notice')!.textContent).toContain('must end after it starts');
  });
});
