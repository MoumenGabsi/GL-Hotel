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
    <app-auth-card heading="Créer un compte" subheading="Réservez votre prochain séjour">
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <div class="cl-form-group">
          <input
            type="text"
            class="cl-form-control"
            formControlName="nom"
            autocomplete="name"
            placeholder="Nom"
            aria-label="Nom"
          />
        </div>
        @if (form.controls.nom.touched && form.controls.nom.invalid) {
          <p class="field-error">Le nom est requis.</p>
        }

        <div class="cl-form-group">
          <input
            type="email"
            class="cl-form-control"
            formControlName="email"
            autocomplete="email"
            placeholder="E-mail"
            aria-label="E-mail"
          />
        </div>
        @if (form.controls.email.touched && form.controls.email.invalid) {
          <p class="field-error">Adresse e-mail valide requise.</p>
        }

        <div class="cl-form-group">
          <input
            type="tel"
            class="cl-form-control"
            formControlName="telephone"
            autocomplete="tel"
            placeholder="Téléphone"
            aria-label="Téléphone"
          />
        </div>
        @if (form.controls.telephone.touched && form.controls.telephone.invalid) {
          <p class="field-error">Le téléphone est requis.</p>
        }

        <div class="cl-form-group">
          <input
            #password
            type="password"
            class="cl-form-control with-toggle"
            formControlName="motDePasse"
            autocomplete="new-password"
            placeholder="Mot de passe"
            aria-label="Mot de passe"
          />
          <app-password-toggle [field]="password" />
        </div>
        @if (form.controls.motDePasse.touched && form.controls.motDePasse.hasError('required')) {
          <p class="field-error">Le mot de passe est requis.</p>
        }
        @if (form.controls.motDePasse.touched && form.controls.motDePasse.hasError('minlength')) {
          <p class="field-error">Le mot de passe doit contenir au moins 8 caractères.</p>
        }

        @if (errorMessage()) {
          <p class="form-error" role="alert">{{ errorMessage() }}</p>
        }

        <div class="cl-form-group">
          <button type="submit" class="cl-form-control cl-btn" [disabled]="loading()">
            {{ loading() ? 'Création...' : 'Créer mon compte' }}
          </button>
        </div>
      </form>
      <p class="card-link">Déjà un compte ? <a routerLink="/login">Se connecter</a></p>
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
        this.errorMessage.set(err?.error?.message ?? 'Inscription impossible.');
      },
    });
  }
}
