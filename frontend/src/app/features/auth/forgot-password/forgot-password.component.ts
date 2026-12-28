import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { AuthCardComponent } from '../shared/auth-card.component';
import { ButtonComponent, FieldComponent, NoticeComponent, fieldError } from '../../../shared/ui';

@Component({
  selector: 'app-forgot-password',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AuthCardComponent,
    ButtonComponent,
    FieldComponent,
    NoticeComponent,
  ],
  styleUrl: '../shared/auth-form.scss',
  template: `
    <app-auth-card
      heading="Forgot your password?"
      subheading="Enter your email to get a reset link"
    >
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <app-field
          label="Email"
          controlId="email"
          [error]="fieldError(form.controls.email, 'Enter a valid email address.')"
        >
          <input id="email" type="email" formControlName="email" autocomplete="email" />
        </app-field>

        @if (message()) {
          <app-notice tone="success">{{ message() }}</app-notice>
        }
        @if (errorMessage()) {
          <app-notice>{{ errorMessage() }}</app-notice>
        }

        <button appButton variant="primary" [block]="true" type="submit" [disabled]="loading()">
          {{ loading() ? 'Sending...' : 'Send reset link' }}
        </button>
      </form>
      <p class="card-link"><a routerLink="/login">Back to sign in</a></p>
    </app-auth-card>
  `,
})
export class ForgotPasswordComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);

  protected readonly fieldError = fieldError;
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
