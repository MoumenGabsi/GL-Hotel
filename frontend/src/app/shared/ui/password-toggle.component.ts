import { Component, input, signal } from '@angular/core';
import { IconComponent } from './icon.component';

/** The eye that shows or hides what is typed: `<app-password-toggle [field]="input" />`. */
@Component({
  selector: 'app-password-toggle',
  imports: [IconComponent],
  host: {
    role: 'button',
    tabindex: '0',
    'aria-label': 'Show password',
    '[attr.aria-pressed]': 'visible()',
    '(click)': 'toggle($event)',
    '(keydown.enter)': 'toggle($event)',
    '(keydown.space)': 'toggle($event)',
  },
  template: `<app-icon [name]="visible() ? 'eye-off' : 'eye'" />`,
  styles: `
    :host {
      position: absolute;
      inset: 0 0 0 auto;
      display: grid;
      place-items: center;
      width: 2.875rem;
      border-radius: var(--radius);
      color: var(--text-muted);
      cursor: pointer;
    }
    :host(:hover) {
      color: var(--text);
    }
    :host(:focus-visible) {
      outline-offset: -3px;
    }
  `,
})
export class PasswordToggleComponent {
  readonly field = input.required<HTMLInputElement>();

  protected readonly visible = signal(false);

  protected toggle(event: Event): void {
    event.preventDefault();
    this.visible.update((visible) => !visible);
    this.field().type = this.visible() ? 'text' : 'password';
  }
}
