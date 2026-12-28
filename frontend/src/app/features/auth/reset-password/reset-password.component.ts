import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-reset-password',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="auth-page">
      <h1>Réinitialiser le mot de passe</h1>
      @if (!token) {
        <p class="error">Lien de réinitialisation invalide.</p>
        <p class="links"><a routerLink="/forgot-password">Demander un nouveau lien</a></p>
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <label
            >Nouveau mot de passe
            <input
              type="password"
              formControlName="nouveauMotDePasse"
              autocomplete="new-password"
            />
          </label>
          @if (
            form.controls.nouveauMotDePasse.touched &&
            form.controls.nouveauMotDePasse.hasError('required')
          ) {
            <p class="error">Le mot de passe est requis.</p>
          }
          @if (
            form.controls.nouveauMotDePasse.touched &&
            form.controls.nouveauMotDePasse.hasError('minlength')
          ) {
            <p class="error">Le mot de passe doit contenir au moins 8 caractères.</p>
          }

          @if (message()) {
            <p class="success">{{ message() }}</p>
          }
          @if (errorMessage()) {
            <p class="error" role="alert">{{ errorMessage() }}</p>
          }

          <button type="submit" [disabled]="loading()">
            {{ loading() ? 'Réinitialisation...' : 'Réinitialiser' }}
          </button>
        </form>
        <p class="links"><a routerLink="/login">Retour à la connexion</a></p>
      }
    </section>
  `,
  styles: `
    .auth-page {
      max-width: 420px;
      margin: 2rem auto;
      padding: 1rem;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    label {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      font-weight: 600;
    }
    input {
      padding: 0.6rem;
      border: 1px solid #ccc;
      border-radius: 4px;
      font-size: 1rem;
    }
    button {
      padding: 0.7rem;
      border: 0;
      border-radius: 4px;
      background: #1f4b99;
      color: #fff;
      font-size: 1rem;
      cursor: pointer;
    }
    button[disabled] {
      opacity: 0.7;
      cursor: default;
    }
    .error {
      color: #b00020;
      margin: 0;
      font-size: 0.9rem;
    }
    .success {
      color: #1b5e20;
      margin: 0;
      font-size: 0.9rem;
    }
    .links {
      margin-top: 1rem;
    }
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
      this.errorMessage.set('Lien de réinitialisation invalide.');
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
        this.errorMessage.set(
          err?.error?.message ?? 'Lien de réinitialisation invalide ou expiré.',
        );
      },
    });
  }
}
