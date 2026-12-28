import { Component, input } from '@angular/core';

/** A titled surface that groups related content. */
@Component({
  selector: 'app-panel',
  template: `
    @if (heading()) {
      <h2>{{ heading() }}</h2>
    }
    <ng-content />
  `,
  styles: `
    :host {
      display: block;
      padding: clamp(1.25rem, 3vw, 2rem);
      border-radius: var(--radius-panel);
      background: var(--surface);
    }
    h2 {
      margin-bottom: 1.25rem;
    }
  `,
})
export class PanelComponent {
  readonly heading = input('');
}
