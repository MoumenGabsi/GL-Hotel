import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="auth-page">
      <h1>Créer un compte</h1>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <label
          >Nom
          <input type="text" formControlName="nom" autocomplete="name" />
        </label>
        @if (form.controls.nom.touched && form.controls.nom.invalid) {
          <p class="error">Le nom est requis.</p>
        }

        <label
          >E-mail
          <input type="email" formControlName="email" autocomplete="email" />
        </label>
        @if (form.controls.email.touched && form.controls.email.invalid) {
          <p class="error">Adresse e-mail valide requise.</p>
        }

        <label
          >Téléphone
          <input type="tel" formControlName="telephone" autocomplete="tel" />
        </label>
        @if (form.controls.telephone.touched && form.controls.telephone.invalid) {
          <p class="error">Le téléphone est requis.</p>
        }

        <label
          >Mot de passe
          <input type="password" formControlName="motDePasse" autocomplete="new-password" />
        </label>
        @if (form.controls.motDePasse.touched && form.controls.motDePasse.hasError('required')) {
          <p class="error">Le mot de passe est requis.</p>
        }
        @if (form.controls.motDePasse.touched && form.controls.motDePasse.hasError('minlength')) {
          <p class="error">Le mot de passe doit contenir au moins 8 caractères.</p>
        }

        @if (errorMessage()) {
          <p class="error" role="alert">{{ errorMessage() }}</p>
        }

        <button type="submit" [disabled]="loading()">
          {{ loading() ? 'Création...' : 'Créer mon compte' }}
        </button>
      </form>
      <p class="links"><a routerLink="/login">Déjà un compte ? Se connecter</a></p>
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
    .links {
      margin-top: 1rem;
    }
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
        this.errorMessage.set(err?.error?.message ?? 'Inscription impossible.');
      },
    });
  }
}
