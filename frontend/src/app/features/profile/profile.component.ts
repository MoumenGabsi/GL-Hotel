import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, type ValidatorFn, Validators } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import {
  ButtonComponent,
  FieldComponent,
  NoticeComponent,
  PageHeaderComponent,
  PanelComponent,
  PasswordToggleComponent,
  fieldError,
} from '../../shared/ui';

const matchingPasswords: ValidatorFn = (control) =>
  control.get('nouveauMotDePasse')?.value === control.get('confirmationMotDePasse')?.value
    ? null
    : { passwordMismatch: true };

@Component({
  selector: 'app-profile',
  imports: [
    ReactiveFormsModule,
    ButtonComponent,
    FieldComponent,
    NoticeComponent,
    PageHeaderComponent,
    PanelComponent,
    PasswordToggleComponent,
  ],
  styleUrl: './profile.component.scss',
  templateUrl: './profile.component.html',
})
export class ProfileComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);

  protected readonly fieldError = fieldError;
  readonly savingProfile = signal(false);
  readonly profileMessage = signal('');
  readonly profileError = signal('');
  readonly savingPassword = signal(false);
  readonly passwordMessage = signal('');
  readonly passwordError = signal('');

  readonly profileForm = this.fb.nonNullable.group({
    nom: ['', [Validators.required, Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email]],
    telephone: ['', [Validators.required, Validators.maxLength(30)]],
  });

  readonly passwordForm = this.fb.nonNullable.group(
    {
      ancienMotDePasse: ['', [Validators.required, Validators.maxLength(128)]],
      nouveauMotDePasse: [
        '',
        [Validators.required, Validators.minLength(8), Validators.maxLength(128)],
      ],
      confirmationMotDePasse: ['', [Validators.required]],
    },
    { validators: [matchingPasswords] },
  );

  constructor() {
    const user = this.auth.user();
    if (user) {
      this.profileForm.patchValue({
        nom: user.nom,
        email: user.email,
        telephone: user.telephone ?? '',
      });
    }
  }

  saveProfile(): void {
    this.profileMessage.set('');
    this.profileError.set('');
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.savingProfile.set(true);
    this.auth.updateProfile(this.profileForm.getRawValue()).subscribe({
      next: (res) => {
        this.savingProfile.set(false);
        this.profileMessage.set(res.message);
        this.profileForm.patchValue({
          nom: res.user.nom,
          email: res.user.email,
          telephone: res.user.telephone ?? '',
        });
      },
      error: (err: HttpErrorResponse) => {
        this.savingProfile.set(false);
        this.profileError.set(err?.error?.message ?? 'Could not update your profile.');
      },
    });
  }

  changePassword(): void {
    this.passwordMessage.set('');
    this.passwordError.set('');
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    const { ancienMotDePasse, nouveauMotDePasse } = this.passwordForm.getRawValue();
    this.savingPassword.set(true);
    this.auth.changePassword({ ancienMotDePasse, nouveauMotDePasse }).subscribe({
      next: (res) => {
        this.savingPassword.set(false);
        this.passwordMessage.set(res.message);
        this.passwordForm.reset();
      },
      error: (err: HttpErrorResponse) => {
        this.savingPassword.set(false);
        this.passwordError.set(err?.error?.message ?? 'Could not change your password.');
      },
    });
  }
}
