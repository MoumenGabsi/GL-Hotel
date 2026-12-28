import { Component, signal } from '@angular/core';

/** Clone of the Colorlib "login-form-20" template with the midnight and gold theme. */
@Component({
  selector: 'app-login',
  styleUrl: './login.scss',
  templateUrl: './login.html',
})
export class Login {
  protected readonly passwordVisible = signal(false);

  protected togglePassword(event: Event): void {
    event.preventDefault();
    this.passwordVisible.update((visible) => !visible);
  }

  // GH-3: call the login API here once it exists. Until then, only stop the
  // browser from reloading the page with the password in the address bar.
  protected signIn(event: Event): void {
    event.preventDefault();
  }
}
