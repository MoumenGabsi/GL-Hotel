import { Component, input } from '@angular/core';

/** A moon going through its phases while something loads. */
@Component({
  selector: 'app-loading',
  template: `
    <span class="moon" aria-hidden="true"></span>
    {{ label() }}
  `,
  host: { role: 'status' },
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.75rem;
      padding: 4rem 1rem;
      color: var(--text-muted);
    }
    .moon {
      position: relative;
      width: 1.75rem;
      height: 1.75rem;
      overflow: hidden;
      border-radius: 50%;
      background: var(--brass);
    }
    .moon::after {
      content: '';
      position: absolute;
      inset: -1px;
      border-radius: 50%;
      background: var(--night);
      transform: translateX(-35%);
      animation: eclipse 2.4s linear infinite;
    }
    @keyframes eclipse {
      from {
        transform: translateX(105%);
      }
      to {
        transform: translateX(-105%);
      }
    }
  `,
})
export class LoadingComponent {
  readonly label = input('Loading...');
}
