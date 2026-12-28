import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from './icon.component';

/** Title of a page, with an optional way back and, as content, the page's main actions. */
@Component({
  selector: 'app-page-header',
  imports: [RouterLink, IconComponent],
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
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 1.75rem;
    }
    .back {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      margin: 0 0 0.75rem -0.25rem;
      text-decoration: none;
    }
    .back:hover {
      text-decoration: underline;
    }
    p {
      margin-top: 0.375rem;
      color: var(--text-muted);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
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
