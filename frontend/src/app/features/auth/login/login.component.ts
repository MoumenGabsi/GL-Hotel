import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

/** Look: the Colorlib "login-form-20" template with the midnight and gold theme. */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  styleUrl: './login.component.scss',
  templateUrl: './login.component.html',
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly passwordVisible = signal(false);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');

  // The browser checks the fields before submitting (ngNativeValidate).
  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: '',
    motDePasse: '',
    seSouvenir: true,
  });

  protected togglePassword(event: Event): void {
    event.preventDefault();
    this.passwordVisible.update((visible) => !visible);
  }

  protected signIn(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set('');
    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => this.router.navigate(['/']),
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.errorMessage.set(
          error.status === 400 || error.status === 401
            ? 'Incorrect email or password.'
            : 'Something went wrong. Please try again.',
        );
      },
    });
  }
}
