import { Component, input } from '@angular/core';

/** The lobby and, beside it, the form of the login, sign-up and password pages. */
@Component({
  selector: 'app-auth-card',
  styleUrl: './auth-card.component.scss',
  template: `
    <div class="lobby"><p>A stay beyond the ordinary</p></div>
    <section class="desk tone-night">
      <div class="content">
        <img src="/images/hotel-del-luna.svg" alt="Hotel Del Luna" width="200" height="100" />
        <h1>{{ heading() }}</h1>
        <p class="subheading">{{ subheading() }}</p>
        <ng-content />
      </div>
    </section>
  `,
})
export class AuthCardComponent {
  readonly heading = input.required<string>();
  readonly subheading = input.required<string>();
}
