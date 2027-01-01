import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ROLE_LABELS } from '../../core/models/auth.model';
import { AuthService } from '../../core/services/auth.service';
import { ButtonComponent, moonPhase, moonPhaseName } from '../../shared/ui';

@Component({
  selector: 'app-home',
  imports: [RouterLink, ButtonComponent],
  styleUrl: './home.component.scss',
  template: `
    @if (auth.user(); as user) {
      <section class="hero tone-hall">
        <div class="inner">
          <div>
            <h1>{{ greeting }}, {{ user.nom }}</h1>
            <p class="moon-name">Tonight's moon: {{ moonName }}</p>
            @if (user.role === 'admin') {
              <div class="actions">
                <a appButton variant="primary" routerLink="/admin/rooms">Manage rooms</a>
                <a appButton routerLink="/admin/rooms/new">Add a room</a>
              </div>
            } @else if (user.role === 'receptionist') {
              <div class="actions">
                <a appButton variant="primary" routerLink="/reception/rooms">See room status</a>
                <a appButton routerLink="/rooms">Find a room</a>
              </div>
            } @else {
              <div class="actions">
                <a appButton variant="primary" routerLink="/rooms">Find a room</a>
                <a appButton routerLink="/reservations">My reservations</a>
              </div>
            }
          </div>
        </div>
      </section>

      <section class="account">
        <h2>Your account</h2>
        <dl>
          <div>
            <dt>Email</dt>
            <dd>{{ user.email }}</dd>
          </div>
          @if (user.telephone) {
            <div>
              <dt>Phone</dt>
              <dd>{{ user.telephone }}</dd>
            </div>
          }
          <div>
            <dt>Account type</dt>
            <dd>{{ roleLabels[user.role] }}</dd>
          </div>
        </dl>
      </section>
    }
  `,
})
export class HomeComponent {
  protected readonly auth = inject(AuthService);
  protected readonly roleLabels = ROLE_LABELS;

  private readonly now = new Date();
  protected readonly greeting = greetingAt(this.now.getHours());
  protected readonly moonName = moonPhaseName(moonPhase(this.now));
}

function greetingAt(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning';
  return hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening';
}
