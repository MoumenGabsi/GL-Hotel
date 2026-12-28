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
          Connecté en tant que <strong>{{ user.nom }}</strong> ({{ user.email }}) — rôle :
          {{ user.role }}
        </p>
        <button type="button" (click)="logout()">Se déconnecter</button>
      } @else {
        <p>Vous n'êtes pas connecté.</p>
        <p class="links">
          <a routerLink="/login">Se connecter</a>
          <span> | </span>
          <a routerLink="/register">Créer un compte</a>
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
