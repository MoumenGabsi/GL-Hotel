import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { ForgotPasswordComponent } from './forgot-password/forgot-password.component';
import { RegisterComponent } from './register/register.component';
import { ResetPasswordComponent } from './reset-password/reset-password.component';

// autoDetectChanges() and no detectChanges(): the page must refresh by itself, as in the app.
describe('Auth pages', () => {
  async function submit(component: Type<unknown>, values: Record<string, string>, url: string) {
    const queryParamMap = convertToParamMap({ token: 'abc' });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap } } },
      ],
    });
    const fixture = TestBed.createComponent(component);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    for (const [name, value] of Object.entries(values)) {
      const input = page.querySelector<HTMLInputElement>(`[formcontrolname=${name}]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    page.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    const call = TestBed.inject(HttpTestingController).expectOne(url);
    // Let the page draw its loading state before the server answers.
    await vi.waitFor(() => expect(button(page).disabled).toBe(true));
    return { fixture, page, call };
  }

  const button = (page: HTMLElement) =>
    page.querySelector<HTMLButtonElement>('button[type=submit]')!;

  it('confirms that a reset link was requested', async () => {
    const { fixture, page, call } = await submit(
      ForgotPasswordComponent,
      { email: 'jean@g-hotel.test' },
      '/api/auth/forgot-password',
    );
    call.flush({ message: 'Link created.' });
    await fixture.whenStable();
    expect(page.querySelector('[role=status]')?.textContent).toBe('Link created.');
    expect(button(page).disabled).toBe(false);
  });

  it('says when the email is already used', async () => {
    const { fixture, page, call } = await submit(
      RegisterComponent,
      {
        nom: 'Jean',
        email: 'jean@g-hotel.test',
        telephone: '20000000',
        motDePasse: 'motdepasse123',
      },
      '/api/auth/register',
    );
    call.flush(
      { message: 'This account already exists.' },
      { status: 409, statusText: 'Conflict' },
    );
    await fixture.whenStable();
    expect(page.querySelector('[role=alert]')?.textContent).toBe('This account already exists.');
    expect(button(page).disabled).toBe(false);
  });

  it('says when a reset link has expired', async () => {
    const { fixture, page, call } = await submit(
      ResetPasswordComponent,
      { nouveauMotDePasse: 'motdepasse123' },
      '/api/auth/reset-password',
    );
    call.flush({ message: 'Link expired.' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    expect(page.querySelector('[role=alert]')?.textContent).toBe('Link expired.');
  });
});
