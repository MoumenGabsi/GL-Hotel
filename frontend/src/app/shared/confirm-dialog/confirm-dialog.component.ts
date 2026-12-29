import { Component, ElementRef, afterNextRender, input, output, viewChild } from '@angular/core';
import { ButtonComponent, NoticeComponent } from '../ui';

/** Asks before something that cannot be undone. Open for as long as it is on the page. */
@Component({
  selector: 'app-confirm-dialog',
  imports: [ButtonComponent, NoticeComponent],
  template: `
    <dialog #dialog aria-labelledby="confirm-heading" (cancel)="$event.preventDefault(); cancel()">
      <h2 id="confirm-heading">{{ heading() }}</h2>
      <p>{{ message() }}</p>
      @if (error()) {
        <app-notice>{{ error() }}</app-notice>
      }
      <div class="actions">
        <button appButton type="button" [disabled]="busy()" (click)="cancel()">
          {{ dismissLabel() }}
        </button>
        <button
          appButton
          type="button"
          variant="danger-solid"
          [disabled]="busy()"
          (click)="confirmed.emit()"
        >
          {{ busy() ? busyLabel() : confirmLabel() }}
        </button>
      </div>
    </dialog>
  `,
  styles: `
    dialog {
      width: min(27rem, calc(100vw - 2rem));
      padding: 1.75rem;
      border: 0;
      border-radius: var(--radius-panel);
      background: var(--surface);
      color: var(--text);
      box-shadow: 0 1.5rem 4rem rgb(16 27 59 / 0.35);
    }
    dialog::backdrop {
      background: rgb(16 27 59 / 0.65);
    }
    p {
      margin-top: 0.75rem;
    }
    app-notice {
      margin-top: 1rem;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      margin-top: 1.75rem;
    }
  `,
})
export class ConfirmDialogComponent {
  readonly heading = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input('Delete');
  readonly busyLabel = input('Deleting...');
  readonly dismissLabel = input('Cancel');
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
