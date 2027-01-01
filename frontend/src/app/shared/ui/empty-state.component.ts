import { Component, input } from '@angular/core';
import { MoonComponent } from './moon.component';

/** Shown in place of an empty list. Put the action that fills it as content. */
@Component({
  selector: 'app-empty-state',
  imports: [MoonComponent],
  template: `
    <app-moon [phase]="0.14" />
    <h2>{{ heading() }}</h2>
    @if (message()) {
      <p>{{ message() }}</p>
    }
    <ng-content />
  `,
  styles: `
    :host {
      --moon-dark: var(--night);
      --moon-light: var(--brass);
      display: grid;
      justify-items: center;
      gap: 0.75rem;
      padding: 4rem 1.5rem;
      border: var(--frame-border);
      border-radius: var(--radius-panel);
      outline: var(--frame-outline);
      background: var(--frame);
      box-shadow: var(--frame-shadow);
      text-align: center;
    }
    app-moon {
      width: 4.5rem;
      margin-bottom: 0.5rem;
    }
    p {
      max-width: 46ch;
      margin-bottom: 0.5rem;
      color: var(--text-muted);
    }
  `,
})
export class EmptyStateComponent {
  readonly heading = input.required<string>();
  readonly message = input('');
}
