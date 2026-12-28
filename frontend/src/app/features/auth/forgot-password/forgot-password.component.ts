import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { AuthCardComponent } from '../shared/auth-card.component';

@Component({
  selector: 'app-forgot-password',
  imports: [ReactiveFormsModule, RouterLink, AuthCardComponent],
  styleUrl: '../shared/auth-form.scss',
  template: `
    <app-auth-card heading="Forgot Password" subheading="Enter your email to get a reset link">
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <div class="cl-form-group">
          <input
            type="email"
            class="cl-form-control"
            formControlName="email"
            autocomplete="email"
            placeholder="Email"
            aria-label="Email"
          />
        </div>
        @if (form.controls.email.touched && form.controls.email.invalid) {
          <p class="field-error">Enter a valid email address.</p>
        }

        @if (message()) {
          <p class="form-success" role="status">{{ message() }}</p>
        }

        @if (errorMessage()) {
          <p class="form-error" role="alert">{{ errorMessage() }}</p>
        }

        <div class="cl-form-group">
          <button type="submit" class="cl-form-control cl-btn" [disabled]="loading()">
            {{ loading() ? 'Sending...' : 'Send link' }}
          </button>
        </div>
      </form>
      <p class="card-link"><a routerLink="/login">Back to sign in</a></p>
    </app-auth-card>
  `,
})
export class ForgotPasswordComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);

  readonly loading = signal(false);
  readonly message = signal('');
  readonly errorMessage = signal('');

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  submit(): void {
    this.message.set('');
    this.errorMessage.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.auth.forgotPassword(this.form.getRawValue().email).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.message.set(res.message);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(err?.error?.message ?? 'Something went wrong. Please try again.');
      },
    });
  }
}
