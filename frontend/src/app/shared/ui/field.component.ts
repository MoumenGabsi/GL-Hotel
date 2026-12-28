import {
  Component,
  ElementRef,
  ViewEncapsulation,
  afterRenderEffect,
  inject,
  input,
} from '@angular/core';

/**
 * Label, hint and error around a native input, select or textarea, which it also styles:
 *
 * `<app-field label="Email" controlId="email" [error]="..."><input id="email" /></app-field>`
 *
 * Use `fieldError()` for the error. An `<app-password-toggle>` can follow the input.
 */
@Component({
  selector: 'app-field',
  // The control belongs to the page using the field, so its styles cannot be scoped.
  encapsulation: ViewEncapsulation.None,
  host: { class: 'field' },
  template: `
    <label [attr.for]="controlId()">{{ label() }}</label>
    <div class="field-control"><ng-content /></div>
    @if (error()) {
      <p class="error" [id]="controlId() + '-error'" [attr.role]="announce() ? 'alert' : null">
        {{ error() }}
      </p>
    }
    @if (hint()) {
      <p class="hint" [id]="controlId() + '-hint'">{{ hint() }}</p>
    }
  `,
  styleUrl: './field.component.scss',
})
export class FieldComponent {
  readonly label = input.required<string>();
  /** The id of the control inside. */
  readonly controlId = input.required<string>();
  readonly error = input('');
  readonly hint = input('');
  /** Reads the error aloud when it appears, for errors that do not wait for the form to be sent. */
  readonly announce = input(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    afterRenderEffect(() => {
      const control = this.host.nativeElement.querySelector('input, select, textarea');
      const describedBy = [
        this.error() && `${this.controlId()}-error`,
        this.hint() && `${this.controlId()}-hint`,
      ].filter(Boolean);
      control?.setAttribute('aria-invalid', String(!!this.error()));
      if (describedBy.length) control?.setAttribute('aria-describedby', describedBy.join(' '));
      else control?.removeAttribute('aria-describedby');
    });
  }
}
