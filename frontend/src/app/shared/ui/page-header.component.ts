import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from './icon.component';

/** Title of a page, with an optional way back and, as content, the page's main actions. */
@Component({
  selector: 'app-page-header',
  imports: [RouterLink, IconComponent],
  host: { class: 'tone-hall' },
  template: `
    <div>
      @if (backLink()) {
        <a class="back" [routerLink]="backLink()"><app-icon name="back" />{{ backLabel() }}</a>
      }
      <h1>{{ heading() }}</h1>
      @if (summary()) {
        <p>{{ summary() }}</p>
      }
    </div>
    <div class="actions"><ng-content /></div>
  `,
  styles: `
    :host {
      position: relative;
      display: grid;
      justify-items: center;
      gap: 1.25rem;
      margin-bottom: var(--hall-gap, 4rem);
      padding: 1.5rem 0 1rem;
      text-align: center;
    }
    /* The lobby, as wide as the window, from the top of the page. */
    :host::before {
      content: '';
      position: absolute;
      z-index: -1;
      inset: -2.5rem auto var(--hall-reach, -2.5rem) 50%;
      width: 100vw;
      margin-left: -50vw;
      background:
        radial-gradient(ellipse 38rem 11rem at 50% 45%, rgb(42 22 5 / 0.75), transparent),
        linear-gradient(rgb(58 32 10 / 0.35), rgb(58 32 10 / 0.35)),
        url('/images/login-background.jpg') center 22% / cover;
      mask-image: linear-gradient(#000 calc(100% - 5rem), transparent);
    }
    h1 {
      font-size: clamp(2.125rem, 1.5rem + 2vw, 3.25rem);
      overflow-wrap: anywhere;
    }
    .back {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      margin-bottom: 0.75rem;
      text-decoration: none;
    }
    .back:hover {
      text-decoration: underline;
    }
    p {
      margin-top: 0.375rem;
      color: var(--text-muted);
      font-size: var(--text-lg);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.75rem;
    }
    .actions:empty {
      display: none;
    }
  `,
})
export class PageHeaderComponent {
  readonly heading = input.required<string>();
  readonly summary = input('');
  readonly backLink = input('');
  readonly backLabel = input('Back');
}
