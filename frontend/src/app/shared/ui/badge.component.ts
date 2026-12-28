import { Component, input } from '@angular/core';

/** A short state, such as `<app-badge tone="success">Free</app-badge>`. The text says it all: colour only helps. */
@Component({
  selector: 'app-badge',
  host: { '[attr.data-tone]': 'tone()' },
  template: `<ng-content />`,
  styles: `
    :host {
      display: inline-block;
      padding: 0.125rem 0.625rem;
      border-radius: 999px;
      background: var(--page);
      color: var(--text);
      font-size: var(--text-sm);
      font-weight: 700;
      white-space: nowrap;
    }
    :host([data-tone='success']) {
      background: var(--success-soft);
      color: var(--success);
    }
    :host([data-tone='attention']) {
      background: color-mix(in srgb, var(--brass) 22%, var(--surface));
      color: var(--link);
    }
  `,
})
export class BadgeComponent {
  readonly tone = input<'neutral' | 'success' | 'attention'>('neutral');
}
