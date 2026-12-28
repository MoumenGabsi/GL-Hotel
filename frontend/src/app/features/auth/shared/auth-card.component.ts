import { Component, input } from '@angular/core';

/** Full-screen background and card shared by the login, sign-up and password pages. */
@Component({
  selector: 'app-auth-card',
  styleUrl: './auth-card.component.scss',
  template: `
    <section class="ftco-section">
      <div class="cl-container">
        <div class="cl-row">
          <div class="cl-col-md-6">
            <div class="login-wrap">
              <div class="brand">
                <img src="/images/hotel-del-luna.svg" alt="Hotel Del Luna" class="brand-logo" />
                <p class="brand-tagline">A stay beyond the ordinary</p>
              </div>

              <div class="login-heading">
                <h3>{{ heading() }}</h3>
                <p>{{ subheading() }}</p>
              </div>

              <ng-content />
            </div>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class AuthCardComponent {
  readonly heading = input.required<string>();
  readonly subheading = input.required<string>();
}
