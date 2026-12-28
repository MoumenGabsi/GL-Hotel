import { Component, input, model } from '@angular/core';

/**
 * Several choices among named options:
 * `<app-checkbox-group label="Amenities" [options]="amenities()" [(selected)]="amenityIds" />`
 */
@Component({
  selector: 'app-checkbox-group',
  template: `
    <fieldset>
      <legend>{{ label() }}</legend>
      <div class="options">
        @for (option of options(); track option.id) {
          <label>
            <input
              type="checkbox"
              [value]="option.id"
              [checked]="selected().includes(option.id)"
              (change)="toggle(option.id)"
            />
            {{ option.name }}
          </label>
        }
      </div>
      <ng-content />
    </fieldset>
  `,
  styles: `
    fieldset {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      margin-bottom: 0.375rem;
      padding: 0;
      font-weight: 700;
      font-size: var(--text-sm);
    }
    .options {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(11rem, 100%), 1fr));
      gap: 0.25rem 1rem;
    }
    label {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-width: 0;
      padding: 0.375rem 0;
      overflow-wrap: anywhere;
      cursor: pointer;
    }
    input {
      flex: none;
      width: 1.125rem;
      height: 1.125rem;
      margin: 0;
      accent-color: var(--action);
    }
  `,
})
export class CheckboxGroupComponent {
  readonly label = input.required<string>();
  readonly options = input.required<readonly { id: number; name: string }[]>();
  /** The ids of the ticked options. */
  readonly selected = model<number[]>([]);

  protected toggle(id: number): void {
    this.selected.update((ids) =>
      ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id],
    );
  }
}
