import { Component, computed, input } from '@angular/core';
import { litPath } from './moon-phase';

let count = 0;

/** The moon at a given phase (0 new, 0.5 full), decorative. Set its `width` from the page. */
@Component({
  selector: 'app-moon',
  template: `
    <svg viewBox="-50 -50 100 100" aria-hidden="true" focusable="false">
      <defs>
        <clipPath [attr.id]="id"><path [attr.d]="lit()" /></clipPath>
        <!-- Gives the seas an uneven shoreline. -->
        <filter [attr.id]="id + '-rough'" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="4" seed="8" />
          <feDisplacementMap in="SourceGraphic" scale="17" />
          <feGaussianBlur stdDeviation="0.5" />
        </filter>
      </defs>
      <circle class="dark" r="49.5" />
      <g [attr.clip-path]="'url(#' + id + ')'">
        <circle class="light" r="50" />
        <g class="seas" [attr.filter]="'url(#' + id + '-rough)'">
          <ellipse cx="-17" cy="-18" rx="15" ry="12" />
          <ellipse cx="8" cy="-19" rx="10" ry="8.5" />
          <ellipse cx="20" cy="-7" rx="10.5" ry="8" />
          <ellipse cx="34" cy="-15" rx="5" ry="6.5" />
          <ellipse cx="31" cy="6" rx="7" ry="9" />
          <ellipse cx="-30" cy="4" rx="12" ry="17" />
          <ellipse cx="-12" cy="19" rx="10" ry="7.5" />
        </g>
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: block;
      width: 6rem;
    }
    svg {
      display: block;
      width: 100%;
      overflow: visible;
    }
    .dark {
      fill: var(--moon-dark, var(--surface));
      stroke: var(--line);
      stroke-width: 0.2;
    }
    .light {
      fill: var(--moon-light, #f1e6cd);
    }
    .seas {
      fill: #d3c19a;
      opacity: 0.7;
    }
  `,
})
export class MoonComponent {
  readonly phase = input(0.5);
  protected readonly id = `moon-${count++}`;
  protected readonly lit = computed(() => litPath(this.phase()));
}
