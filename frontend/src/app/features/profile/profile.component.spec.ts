import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ProfileComponent } from './profile.component';

describe('Profile page', () => {
  const user = {
    id: 7,
    nom: 'Jean Test',
    email: 'jean@g-hotel.test',
    telephone: '20000000',
    role: 'client' as const,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  async function open() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);
    auth.me().subscribe();
    http.expectOne('/api/auth/me').flush({ user });
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    return { fixture, page: fixture.nativeElement as HTMLElement, http, auth };
  }

  const fill = (page: HTMLElement, values: Record<string, string>) => {
    for (const [name, value] of Object.entries(values)) {
      const input = page.querySelector<HTMLInputElement>(`[formcontrolname=${name}]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
  };
  const submit = (page: HTMLElement, formIndex = 0) =>
    page
      .querySelectorAll('form')
      [formIndex].dispatchEvent(new Event('submit', { cancelable: true }));

  it('saves the details without sending an id and shows a confirmation', async () => {
    const { fixture, page, http, auth } = await open();
    fill(page, {
      nom: 'Jean Modifié',
      email: 'jean.modifie@g-hotel.test',
      telephone: '99111222',
    });
    submit(page);

    const call = http.expectOne('/api/profile');
    expect(call.request.method).toBe('PUT');
    expect(call.request.body).toEqual({
      nom: 'Jean Modifié',
      email: 'jean.modifie@g-hotel.test',
      telephone: '99111222',
    });
    call.flush({
      user: { ...user, ...call.request.body },
      message: 'Your profile has been updated.',
    });
    await fixture.whenStable();
    expect(page.querySelector('[role=status]')?.textContent).toBe('Your profile has been updated.');
    expect(auth.user()?.nom).toBe('Jean Modifié');
    http.verify();
  });

  it('shows the server error when the email is already used', async () => {
    const { fixture, page, http } = await open();
    fill(page, { email: 'autre@g-hotel.test' });
    submit(page);
    http
      .expectOne('/api/profile')
      .flush(
        { message: 'An account with this email already exists.' },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();
    expect(page.querySelector('[role=alert]')?.textContent).toBe(
      'An account with this email already exists.',
    );
    http.verify();
  });

  it('does not send invalid details', async () => {
    const { page, http } = await open();
    fill(page, { email: 'pas-un-email' });
    submit(page);
    http.expectNone('/api/profile');
    expect(page.querySelector('.field .error')?.textContent).toContain('valid email');
    http.verify();
  });

  it('checks the new password confirmation before sending it', async () => {
    const { fixture, page, http } = await open();
    fill(page, {
      ancienMotDePasse: 'motdepasse123',
      nouveauMotDePasse: 'nouveau-mdp-456',
      confirmationMotDePasse: 'autre-mdp-456',
    });
    submit(page, 1);
    http.expectNone('/api/profile/password');
    expect(page.querySelector('.field .error')?.textContent).toContain('do not match');

    fill(page, { confirmationMotDePasse: 'nouveau-mdp-456' });
    submit(page, 1);
    const call = http.expectOne('/api/profile/password');
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual({
      ancienMotDePasse: 'motdepasse123',
      nouveauMotDePasse: 'nouveau-mdp-456',
    });
    call.flush({ message: 'Your password has been changed.' });
    await fixture.whenStable();
    expect(page.querySelector('[role=status]')?.textContent).toBe(
      'Your password has been changed.',
    );
    http.verify();
  });

  it('shows an alert when the current password is wrong', async () => {
    const { fixture, page, http } = await open();
    fill(page, {
      ancienMotDePasse: 'mauvais-mdp',
      nouveauMotDePasse: 'nouveau-mdp-456',
      confirmationMotDePasse: 'nouveau-mdp-456',
    });
    submit(page, 1);
    http
      .expectOne('/api/profile/password')
      .flush(
        { message: 'Incorrect current password.' },
        { status: 400, statusText: 'Bad Request' },
      );
    await fixture.whenStable();
    expect(page.querySelector('[role=alert]')?.textContent).toBe('Incorrect current password.');
    http.verify();
  });
});
