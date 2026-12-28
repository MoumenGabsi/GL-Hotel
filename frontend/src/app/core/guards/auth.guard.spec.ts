import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { type CanActivateFn, provideRouter } from '@angular/router';
import { firstValueFrom, isObservable, of } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { adminGuard, receptionGuard, roleGuard } from './auth.guard';

describe('Role guards', () => {
  async function check(guard: CanActivateFn, role: string | null): Promise<string | true> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const result = TestBed.runInInjectionContext(() => guard({} as never, {} as never));
    const done = firstValueFrom(isObservable(result) ? result : of(result));
    const me = await vi.waitFor(() => http.expectOne('/api/auth/me'));
    if (role) me.flush({ user: { id: 1, nom: 'Test', role } });
    else me.flush({}, { status: 401, statusText: 'Unauthorized' });
    const value = await done;
    http.verify();
    return value === true ? true : String(value);
  }

  it('admits the roles named in a reusable roleGuard', async () => {
    const guard = roleGuard('client', 'receptionist');
    expect(await check(guard, 'client')).toBe(true);
    expect(await check(guard, 'receptionist')).toBe(true);
    expect(await check(guard, 'admin')).toBe('/');
    expect(await check(guard, null)).toBe('/login');
  });

  it('keeps non-admins out with adminGuard', async () => {
    expect(await check(adminGuard, 'admin')).toBe(true);
    expect(await check(adminGuard, 'receptionist')).toBe('/');
    expect(await check(adminGuard, 'client')).toBe('/');
    expect(await check(adminGuard, null)).toBe('/login');
  });

  it('lets receptionists and administrators through receptionGuard', async () => {
    expect(await check(receptionGuard, 'admin')).toBe(true);
    expect(await check(receptionGuard, 'receptionist')).toBe(true);
    expect(await check(receptionGuard, 'client')).toBe('/');
    expect(await check(receptionGuard, null)).toBe('/login');
  });
});
