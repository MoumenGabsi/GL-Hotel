import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { AuthCardComponent } from '../shared/auth-card.component';
import { PasswordToggleComponent } from '../shared/password-toggle.component';

@Component({
  selector: 'app-reset-password',
  imports: [ReactiveFormsModule, RouterLink, AuthCardComponent, PasswordToggleComponent],
  styleUrl: '../shared/auth-form.scss',
  template: `
    <app-auth-card heading="Reset Password" subheading="Choose a new password">
      @if (!token) {
        <p class="form-error" role="alert">Invalid reset link.</p>
        <p class="card-link"><a routerLink="/forgot-password">Request a new link</a></p>
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="cl-form-group">
            <input
              #password
              type="password"
              class="cl-form-control with-toggle"
              formControlName="nouveauMotDePasse"
              autocomplete="new-password"
              placeholder="New password"
              aria-label="New password"
            />
            <app-password-toggle [field]="password" />
          </div>
          @if (
            form.controls.nouveauMotDePasse.touched &&
            form.controls.nouveauMotDePasse.hasError('required')
          ) {
            <p class="field-error">Password is required.</p>
          }
          @if (
            form.controls.nouveauMotDePasse.touched &&
            form.controls.nouveauMotDePasse.hasError('minlength')
          ) {
            <p class="field-error">Password must be at least 8 characters.</p>
          }

          @if (message()) {
            <p class="form-success" role="status">{{ message() }}</p>
          }

          @if (errorMessage()) {
            <p class="form-error" role="alert">{{ errorMessage() }}</p>
          }

          <div class="cl-form-group">
            <button type="submit" class="cl-form-control cl-btn" [disabled]="loading()">
              {{ loading() ? 'Resetting...' : 'Reset password' }}
            </button>
          </div>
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
