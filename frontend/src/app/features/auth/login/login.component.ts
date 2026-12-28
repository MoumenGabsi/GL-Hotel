import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="auth-page">
      <h1>Connexion</h1>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <label>
          E-mail
          <input type="email" formControlName="email" autocomplete="email" />
        </label>
        @if (form.controls.email.touched && form.controls.email.invalid) {
          <p class="error">Adresse e-mail valide requise.</p>
        }

        <label>
          Mot de passe
          <input type="password" formControlName="motDePasse" autocomplete="current-password" />
        </label>
        @if (form.controls.motDePasse.touched && form.controls.motDePasse.invalid) {
          <p class="error">Le mot de passe est requis.</p>
        }

        @if (errorMessage) {
          <p class="error" role="alert">{{ errorMessage }}</p>
        }

        <button type="submit" [disabled]="loading">{{ loading ? 'Connexion...' : 'Se connecter' }}</button>
      </form>
      <p class="links">
        <a routerLink="/forgot-password">Mot de passe oublie ?</a>
        <span> | </span>
        <a routerLink="/register">Creer un compte</a>
      </p>
    </section>
  `,
  styles: `
    .auth-page { max-width: 420px; margin: 2rem auto; padding: 1rem; }
    form { display: flex; flex-direction: column; gap: 0.75rem; }
    label { display: flex; flex-direction: column; gap: 0.25rem; font-weight: 600; }
    input { padding: 0.6rem; border: 1px solid #ccc; border-radius: 4px; font-size: 1rem; }
    button { padding: 0.7rem; border: 0; border-radius: 4px; background: #1f4b99; color: #fff; font-size: 1rem; cursor: pointer; }
    button[disabled] { opacity: 0.7; cursor: default; }
    .error { color: #b00020; margin: 0; font-size: 0.9rem; }
    .links { margin-top: 1rem; }
  `,
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  loading = false;
  errorMessage = '';

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    motDePasse: ['', [Validators.required]],
  });

  submit(): void {
    this.errorMessage = '';
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading = true;
    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => {
        this.loading = false;
        this.router.navigate(['/']);
      },
      error: (err) => {
        this.loading = false;
        this.errorMessage = err?.error?.message ?? 'Identifiants invalides.';
      },
    });
  }
}
