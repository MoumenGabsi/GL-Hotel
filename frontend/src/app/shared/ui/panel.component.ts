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
      border: var(--frame-border);
      border-radius: var(--radius-panel);
      outline: var(--frame-outline);
      background: var(--frame);
      box-shadow: var(--frame-shadow);
    }
    h2 {
      margin-bottom: 1.25rem;
    }
  `,
})
export class PanelComponent {
  readonly heading = input('');
}
