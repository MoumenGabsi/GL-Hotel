import { Component, ElementRef, afterNextRender, input, output, viewChild } from '@angular/core';

/** Asks before something that cannot be undone. Open for as long as it is on the page. */
@Component({
  selector: 'app-confirm-dialog',
  template: `
    <dialog #dialog aria-labelledby="confirm-heading" (cancel)="$event.preventDefault(); cancel()">
      <h2 id="confirm-heading">{{ heading() }}</h2>
      <p>{{ message() }}</p>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      <div class="actions">
        <button type="button" [disabled]="busy()" (click)="cancel()">Cancel</button>
        <button type="button" class="danger" [disabled]="busy()" (click)="confirmed.emit()">
          {{ busy() ? 'Deleting...' : 'Delete' }}
        </button>
      </div>
    </dialog>
  `,
  styles: `
    dialog {
      width: min(420px, calc(100vw - 2rem));
      padding: 1.5rem;
      border: 0;
      border-radius: 8px;
      color: inherit;
    }
    dialog::backdrop {
      background: rgba(8, 12, 26, 0.55);
    }
    h2 {
      margin: 0 0 0.75rem;
      font-size: 1.2rem;
    }
    .error {
      color: #b3261e;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      margin-top: 1.25rem;
    }
    button {
      padding: 0.55rem 1rem;
      border: 1px solid #c3cad5;
      border-radius: 4px;
      background: #fff;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    .danger {
      border-color: #b3261e;
      background: #b3261e;
      color: #fff;
    }
    button:disabled {
      opacity: 0.6;
      cursor: default;
    }
  `,
})
export class ConfirmDialogComponent {
  readonly heading = input.required<string>();
  readonly message = input.required<string>();
  readonly error = input('');
  readonly busy = input(false);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected cancel(): void {
    if (!this.busy()) this.cancelled.emit();
  }
}
