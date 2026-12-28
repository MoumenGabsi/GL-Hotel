import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let page: HTMLElement;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(LoginComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    page = fixture.nativeElement as HTMLElement;
  });

  const type = (selector: string, value: string) => {
    const input = page.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const submit = () => {
    type('[name=email]', 'jean@g-hotel.test');
    type('[name=password]', 'motdepasse123');
    page.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    return http.expectOne('/api/auth/login');
  };

  it('shows and hides the password', () => {
    const input = page.querySelector<HTMLInputElement>('#password-field')!;
    const eye = page.querySelector<HTMLElement>('app-password-toggle')!;
    expect(input.type).toBe('password');

    eye.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');

    eye.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(input.type).toBe('password');
  });

  it('logs in and goes to the home page', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const call = submit();
    expect(call.request.body).toEqual({
      email: 'jean@g-hotel.test',
      motDePasse: 'motdepasse123',
      seSouvenir: true,
    });
    call.flush({ user: { id: 1 } });
    expect(navigate).toHaveBeenCalledWith(['/']);
  });

  it('shows an error and lets the visitor try again', () => {
    submit().flush({}, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Incorrect email');
    expect(page.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(false);
  });
});
