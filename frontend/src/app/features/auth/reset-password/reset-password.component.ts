import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { AuthCardComponent } from '../shared/auth-card.component';
import {
  ButtonComponent,
  FieldComponent,
  NoticeComponent,
  PasswordToggleComponent,
  fieldError,
} from '../../../shared/ui';

@Component({
  selector: 'app-reset-password',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AuthCardComponent,
    ButtonComponent,
    FieldComponent,
    NoticeComponent,
    PasswordToggleComponent,
  ],
  styleUrl: '../shared/auth-form.scss',
  template: `
    <app-auth-card heading="Reset your password" subheading="Choose a new password">
      @if (!token) {
        <app-notice>This reset link is not valid.</app-notice>
        <p class="card-link"><a routerLink="/forgot-password">Request a new link</a></p>
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <app-field
            label="New password"
            controlId="password"
            hint="At least 8 characters"
            [error]="
              fieldError(form.controls.nouveauMotDePasse, {
                required: 'Password is required.',
                minlength: 'Password must be at least 8 characters.',
              })
            "
          >
            <input
              #password
              id="password"
              type="password"
              formControlName="nouveauMotDePasse"
              autocomplete="new-password"
            />
            <app-password-toggle [field]="password" />
          </app-field>

          @if (message()) {
            <app-notice tone="success">{{ message() }}</app-notice>
          }
          @if (errorMessage()) {
            <app-notice>{{ errorMessage() }}</app-notice>
          }

          <button appButton variant="primary" [block]="true" type="submit" [disabled]="loading()">
            {{ loading() ? 'Resetting...' : 'Reset password' }}
          </button>
        </form>
        <p class="card-link"><a routerLink="/login">Back to sign in</a></p>
      }
    </app-auth-card>
  `,
})
export class ResetPasswordComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly token = this.route.snapshot.queryParamMap.get('token') ?? '';
  protected readonly fieldError = fieldError;
  readonly loading = signal(false);
  readonly message = signal('');
  readonly errorMessage = signal('');

  readonly form = this.fb.nonNullable.group({
    nouveauMotDePasse: ['', [Validators.required, Validators.minLength(8)]],
  });

  submit(): void {
    this.message.set('');
    this.errorMessage.set('');
    if (!this.token) {
      this.errorMessage.set('Invalid reset link.');
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.auth.resetPassword(this.token, this.form.getRawValue().nouveauMotDePasse).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.message.set(res.message);
        setTimeout(() => this.router.navigate(['/login']), 1200);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(err?.error?.message ?? 'Invalid or expired reset link.');
      },
    });
  }
}
