import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { AuthCardComponent } from '../shared/auth-card.component';
import {
  ButtonComponent,
  FieldComponent,
  NoticeComponent,
  PasswordToggleComponent,
} from '../../../shared/ui';

@Component({
  selector: 'app-login',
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
  templateUrl: './login.component.html',
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');

  // The browser checks the fields before submitting (ngNativeValidate).
  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: '',
    motDePasse: '',
    seSouvenir: true,
  });

  protected signIn(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set('');
    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => this.router.navigate(['/']),
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.errorMessage.set(
          error.status === 400 || error.status === 401
            ? 'Incorrect email or password.'
            : 'Something went wrong. Please try again.',
        );
      },
    });
  }
}
