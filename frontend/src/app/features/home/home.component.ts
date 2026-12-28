import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="home">
      <h1>G-Hotel</h1>
      @if (auth.user(); as user) {
        <p>
          Signed in as <strong>{{ user.nom }}</strong> ({{ user.email }}) — role:
          {{ user.role }}
        </p>
        <button type="button" (click)="logout()">Log out</button>
      } @else {
        <p>You are not signed in.</p>
        <p class="links">
          <a routerLink="/login">Sign in</a>
          <span> | </span>
          <a routerLink="/register">Create an account</a>
        </p>
      }
    </section>
  `,
  styles: `
    .home {
      max-width: 720px;
      margin: 2rem auto;
      padding: 1rem;
    }
    button {
      padding: 0.6rem 1rem;
      border: 0;
      border-radius: 4px;
      background: #8b1a1a;
      color: #fff;
      cursor: pointer;
    }
    .links a {
      margin-right: 0.5rem;
    }
  `,
})
export class HomeComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  logout(): void {
    this.auth.logout().subscribe({
      next: () => this.router.navigate(['/login']),
      error: () => {
        this.auth.clearSession();
        this.router.navigate(['/login']);
      },
    });
  }
}
