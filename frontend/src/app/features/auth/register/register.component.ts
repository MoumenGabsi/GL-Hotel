import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { AuthCardComponent } from '../shared/auth-card.component';
import { PasswordToggleComponent } from '../shared/password-toggle.component';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, AuthCardComponent, PasswordToggleComponent],
  styleUrl: '../shared/auth-form.scss',
  template: `
    <app-auth-card heading="Create Account" subheading="Book your next stay">
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <div class="cl-form-group">
          <input
            type="text"
            class="cl-form-control"
            formControlName="nom"
            autocomplete="name"
            placeholder="Name"
            aria-label="Name"
          />
        </div>
        @if (form.controls.nom.touched && form.controls.nom.invalid) {
          <p class="field-error">Name is required.</p>
        }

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

        <div class="cl-form-group">
          <input
            type="tel"
            class="cl-form-control"
            formControlName="telephone"
            autocomplete="tel"
            placeholder="Phone"
            aria-label="Phone"
          />
        </div>
        @if (form.controls.telephone.touched && form.controls.telephone.invalid) {
          <p class="field-error">Phone number is required.</p>
        }

        <div class="cl-form-group">
          <input
            #password
            type="password"
            class="cl-form-control with-toggle"
            formControlName="motDePasse"
            autocomplete="new-password"
            placeholder="Password"
            aria-label="Password"
          />
          <app-password-toggle [field]="password" />
        </div>
        @if (form.controls.motDePasse.touched && form.controls.motDePasse.hasError('required')) {
          <p class="field-error">Password is required.</p>
        }
        @if (form.controls.motDePasse.touched && form.controls.motDePasse.hasError('minlength')) {
          <p class="field-error">Password must be at least 8 characters.</p>
        }

        @if (errorMessage()) {
          <p class="form-error" role="alert">{{ errorMessage() }}</p>
        }

        <div class="cl-form-group">
          <button type="submit" class="cl-form-control cl-btn" [disabled]="loading()">
            {{ loading() ? 'Creating...' : 'Create account' }}
          </button>
        </div>
      </form>
      <p class="card-link">Already have an account? <a routerLink="/login">Sign in</a></p>
    </app-auth-card>
  `,
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly errorMessage = signal('');

  readonly form = this.fb.nonNullable.group({
    nom: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    telephone: ['', [Validators.required]],
    motDePasse: ['', [Validators.required, Validators.minLength(8)]],
  });

  submit(): void {
    this.errorMessage.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.auth.register(this.form.getRawValue()).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigate(['/']);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(err?.error?.message ?? 'Something went wrong. Please try again.');
      },
    });
  }
}
