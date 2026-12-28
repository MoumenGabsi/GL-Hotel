import { Component, input } from '@angular/core';
import { IconComponent } from './icon.component';

/** A message about what just happened, read aloud by screen readers. */
@Component({
  selector: 'app-notice',
  imports: [IconComponent],
  template: `
    <app-icon [name]="tone() === 'error' ? 'alert' : 'check'" />
    <span><ng-content /></span>
  `,
  host: {
    '[attr.role]': "tone() === 'error' ? 'alert' : 'status'",
    '[class.success]': "tone() === 'success'",
  },
  styles: `
    :host {
      display: flex;
      gap: 0.625rem;
      padding: 0.75rem 0.875rem;
      border-radius: var(--radius);
      background: var(--danger-soft);
      color: var(--danger);
      overflow-wrap: anywhere;
    }
    :host(.success) {
      background: var(--success-soft);
      color: var(--success);
    }
    app-icon {
      margin-top: 0.125em;
    }
  `,
})
export class NoticeComponent {
  readonly tone = input<'error' | 'success'>('error');
}
