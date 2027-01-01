import { Component, input } from '@angular/core';

/** A photo cropped to 3:2, or a plain placeholder without one. Set its `width` from the page. */
@Component({
  selector: 'app-photo',
  template: `
    @if (src()) {
      <img [src]="src()" [alt]="alt()" loading="lazy" />
    } @else {
      <span>No photo</span>
    }
  `,
  styles: `
    :host {
      display: grid;
      width: 6rem;
      aspect-ratio: 3 / 2;
      overflow: hidden;
      border-radius: var(--radius);
      background: var(--photo-fallback, var(--page));
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    span {
      place-self: center;
      padding: 0.125rem 0.5rem;
      border-radius: var(--radius);
      background: var(--page);
      color: var(--text-muted);
      font-size: 0.8125rem;
    }
  `,
})
export class PhotoComponent {
  readonly src = input<string | undefined>();
  readonly alt = input('');
}
