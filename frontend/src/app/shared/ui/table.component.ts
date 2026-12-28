import { Component, ViewEncapsulation } from '@angular/core';

/**
 * Styles the native table inside: `<app-table><table>...</table></app-table>`.
 *
 * On a phone each row becomes a block, so give cells that need one a `data-label`.
 * Cell classes: `numeric` aligns figures, `actions` holds the row's buttons.
 */
@Component({
  selector: 'app-table',
  // The table belongs to the page using it, so its styles cannot be scoped.
  encapsulation: ViewEncapsulation.None,
  template: `<ng-content />`,
  styleUrl: './table.component.scss',
})
export class TableComponent {}
