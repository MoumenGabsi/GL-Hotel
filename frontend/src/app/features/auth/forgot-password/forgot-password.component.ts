import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="auth-page">
      <h1>Mot de passe oublié</h1>
      <p>Entrez votre e-mail. Si un compte existe, un lien de réinitialisation sera généré.</p>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <label>E-mail
          <input type="email" formControlName="email" autocomplete="email" />
        </label>
        @if (form.controls.email.touched && form.controls.email.invalid) { <p class="error">Adresse e-mail valide requise.</p> }
        @if (message) { <p class="success">{{ message }}</p> }
        @if (errorMessage) { <p class="error" role="alert">{{ errorMessage }}</p> }
        <button type="submit" [disabled]="loading">{{ loading ? 'Envoi...' : 'Envoyer le lien' }}</button>
      </form>
      <p class="links"><a routerLink="/login">Retour à la connexion</a></p>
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
    .success { color: #1b5e20; margin: 0; font-size: 0.9rem; }
    .links { margin-top: 1rem; }
  `,
})
export class ForgotPasswordComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);

  loading = false;
  message = '';
  errorMessage = '';

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  submit(): void {
    this.message = '';
    this.errorMessage = '';
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading = true;
    this.auth.forgotPassword(this.form.getRawValue().email).subscribe({
      next: (res) => {
        this.loading = false;
        this.message = res.message;
      },
      error: (err) => {
        this.loading = false;
        this.errorMessage = err?.error?.message ?? 'Une erreur est survenue.';
      },
    });
  }
}
