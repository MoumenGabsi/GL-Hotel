import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Login } from './login';

describe('Login', () => {
  let fixture: ComponentFixture<Login>;
  let page: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    page = fixture.nativeElement as HTMLElement;
  });

  it('shows and hides the password', () => {
    const input = page.querySelector<HTMLInputElement>('#password-field')!;
    const eye = page.querySelector<HTMLElement>('.field-icon')!;
    expect(input.type).toBe('password');

    eye.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');
    expect(eye.getAttribute('aria-pressed')).toBe('true');

    eye.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(input.type).toBe('password');
  });

  it('never lets the browser submit the form, which would put the password in the URL', () => {
    const event = new Event('submit', { cancelable: true });
    page.querySelector('form')!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});
