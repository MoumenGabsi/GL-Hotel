import { Component, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'danger-solid';

/**
 * The look of every button, on a real button or link:
 * `<button appButton variant="primary">Save room</button>`, `<a appButton routerLink="/">Cancel</a>`.
 */
@Component({
  selector: 'button[appButton], a[appButton]',
  template: `<ng-content />`,
  host: {
    '[class.primary]': "variant() === 'primary'",
    '[class.danger]': "variant() === 'danger' || variant() === 'danger-solid'",
    '[class.solid]': "variant() === 'danger-solid'",
    '[class.small]': 'small()',
    '[class.block]': 'block()',
  },
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.5em;
      min-height: 2.75rem;
      padding: 0.5rem 1.125rem;
      border: 1px solid var(--control-line);
      border-radius: var(--radius);
      background: var(--button-fill);
      box-shadow: var(--button-shadow);
      color: var(--text);
      font: 700 1rem/1.2 var(--font-body);
      text-decoration: none;
      white-space: nowrap;
      cursor: pointer;
      transition:
        background-color 0.15s,
        border-color 0.15s,
        color 0.15s;
    }
    :host(:hover) {
      background: var(--surface-hover);
      border-color: var(--text);
    }
    :host(.primary) {
      border-color: var(--action);
      background: var(--action-fill);
      box-shadow: var(--action-shadow);
      color: var(--on-action);
    }
    :host(.primary:hover) {
      border-color: var(--action-hover);
      background: var(--action-fill-hover);
    }
    :host(.danger) {
      color: var(--danger);
    }
    :host(.danger:hover) {
      border-color: var(--danger);
      background: var(--danger-soft);
    }
    :host(.solid),
    :host(.solid:hover) {
      border-color: var(--danger);
      background: var(--danger);
      color: var(--surface);
    }
    :host(.small) {
      min-height: 2.25rem;
      padding: 0.25rem 0.75rem;
      font-size: var(--text-sm);
    }
    :host(.block) {
      width: 100%;
    }
    :host(:disabled) {
      opacity: 0.6;
      pointer-events: none;
    }
  `,
})
export class ButtonComponent {
  readonly variant = input<ButtonVariant>('secondary');
  readonly small = input(false);
  /** As wide as its container. */
  readonly block = input(false);
}
