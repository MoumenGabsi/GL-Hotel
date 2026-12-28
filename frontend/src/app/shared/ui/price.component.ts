import { Component, input } from '@angular/core';
import { formatTnd } from '../money';

/**
 * A price in dinars and, when a promotion lowers it, the usual one crossed out:
 * `<app-price [usual]="room.pricePerNightMillimes" [offer]="room.currentOffer?.priceMillimes" />`
 */
@Component({
  selector: 'app-price',
  template: `
    @if (offer(); as reduced) {
      <span class="hidden">Usual price: </span><s>{{ formatTnd(usual()) }}</s>
      <span class="hidden"> Now: </span><strong>{{ formatTnd(reduced) }}</strong>
    } @else {
      {{ formatTnd(usual()) }}
    }
  `,
  styles: `
    :host {
      display: inline-block;
      white-space: nowrap;
    }
    s {
      display: block;
      color: var(--text-muted);
      font-size: var(--text-sm);
    }
    strong {
      font-weight: 700;
    }
    /* Read aloud only: a crossed-out text sounds like any other. */
    .hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  `,
})
export class PriceComponent {
  /** Both in millimes. */
  readonly usual = input.required<number>();
  readonly offer = input<number | null>();
  protected readonly formatTnd = formatTnd;
}
