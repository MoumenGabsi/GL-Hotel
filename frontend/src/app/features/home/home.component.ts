import { Component, DestroyRef, afterNextRender, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ROLE_LABELS } from '../../core/models/auth.model';
import { AuthService } from '../../core/services/auth.service';
import { ButtonComponent, MoonComponent, moonPhase, moonPhaseName } from '../../shared/ui';

const RISE_MS = 1800;

@Component({
  selector: 'app-home',
  imports: [RouterLink, ButtonComponent, MoonComponent],
  styleUrl: './home.component.scss',
  template: `
    @if (auth.user(); as user) {
      <section class="hero tone-night">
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
          <app-moon [phase]="phase()" />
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
  private readonly tonight = moonPhase(this.now);
  protected readonly greeting = greetingAt(this.now.getHours());
  protected readonly moonName = moonPhaseName(this.tonight);
  protected readonly phase = signal(this.tonight);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (!window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) return;
      // The moon runs from new to tonight's phase, once.
      const start = performance.now();
      const step = (time: number) => {
        const progress = Math.min(1, Math.max(0, (time - start) / RISE_MS));
        this.phase.set(this.tonight * (1 - (1 - progress) ** 3));
        if (progress < 1) frame = requestAnimationFrame(step);
      };
      let frame = requestAnimationFrame(step);
      destroyRef.onDestroy(() => cancelAnimationFrame(frame));
    });
  }
}

function greetingAt(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning';
  return hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening';
}
