import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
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
  selector: 'app-register',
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
    <app-auth-card heading="Create your account" subheading="Book your next stay">
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <app-field
          label="Name"
          controlId="name"
          [error]="fieldError(form.controls.nom, 'Name is required.')"
        >
          <input id="name" type="text" formControlName="nom" autocomplete="name" />
        </app-field>

        <app-field
          label="Email"
          controlId="email"
          [error]="fieldError(form.controls.email, 'Enter a valid email address.')"
        >
          <input id="email" type="email" formControlName="email" autocomplete="email" />
        </app-field>

        <app-field
          label="Phone"
          controlId="phone"
          [error]="fieldError(form.controls.telephone, 'Phone number is required.')"
        >
          <input id="phone" type="tel" formControlName="telephone" autocomplete="tel" />
        </app-field>

        <app-field
          label="Password"
          controlId="password"
          hint="At least 8 characters"
          [error]="
            fieldError(form.controls.motDePasse, {
              required: 'Password is required.',
              minlength: 'Password must be at least 8 characters.',
            })
          "
        >
          <input
            #password
            id="password"
            type="password"
            formControlName="motDePasse"
            autocomplete="new-password"
          />
          <app-password-toggle [field]="password" />
        </app-field>

        @if (errorMessage()) {
          <app-notice>{{ errorMessage() }}</app-notice>
        }

        <button appButton variant="primary" [block]="true" type="submit" [disabled]="loading()">
          {{ loading() ? 'Creating account...' : 'Create account' }}
        </button>
      </form>
      <p class="card-link">Already have an account? <a routerLink="/login">Sign in</a></p>
    </app-auth-card>
  `,
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly fieldError = fieldError;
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
