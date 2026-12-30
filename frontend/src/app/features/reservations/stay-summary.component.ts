import { Component, computed, input } from '@angular/core';
import { Quote } from '../../core/models/reservation.model';
import { formatDate } from '../../shared/hotel-date';
import { PriceComponent, TableComponent } from '../../shared/ui';

/** The room, the dates and the price of each night, for a stay booked or about to be. */
@Component({
  selector: 'app-stay-summary',
  imports: [PriceComponent, TableComponent],
  template: `
    <dl>
      <div>
        <dt>Room</dt>
        <dd>{{ stay().room.type.name }}, room {{ stay().room.number }}</dd>
      </div>
      <div>
        <dt>Arrival</dt>
        <dd>{{ formatDate(stay().checkIn) }}</dd>
      </div>
      <div>
        <dt>Departure</dt>
        <dd>{{ formatDate(stay().checkOut) }}</dd>
      </div>
      <div>
        <dt>Guests</dt>
        <dd>{{ stay().guests }}</dd>
      </div>
    </dl>
    <app-table>
      <table>
        <thead>
          <tr>
            <th scope="col">Night of</th>
            <th scope="col" class="numeric">Price</th>
          </tr>
        </thead>
        <tbody>
          @for (night of stay().nights; track night.night) {
            <tr>
              <td data-label="Night of">{{ formatDate(night.night) }}</td>
              <td data-label="Price" class="numeric">
                <app-price
                  [usual]="night.basePriceMillimes"
                  [offer]="offer(night.priceMillimes, night.basePriceMillimes)"
                />
              </td>
            </tr>
          }
        </tbody>
      </table>
    </app-table>
    <p class="total">
      Total for {{ nights() }}
      <app-price
        [usual]="stay().usualTotalMillimes"
        [offer]="offer(stay().totalMillimes, stay().usualTotalMillimes)"
      />
    </p>
  `,
  styles: `
    dl {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem 3rem;
      margin: 0 0 1.5rem;
    }
    dt {
      color: var(--text-muted);
      font-size: var(--text-sm);
    }
    dd {
      margin: 0.125rem 0 0;
      font-weight: 700;
    }
    .total {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      margin-top: 1.25rem;
      font-weight: 700;
    }
    .total app-price {
      font-size: var(--text-xl);
      text-align: right;
    }
  `,
})
export class StaySummaryComponent {
  readonly stay = input.required<Omit<Quote, 'changeableUntil'>>();
  protected readonly formatDate = formatDate;
  protected readonly nights = computed(() => {
    const count = this.stay().nights.length;
    return `${count} ${count === 1 ? 'night' : 'nights'}`;
  });

  /** The price to pay, only when promotions lower it. */
  protected offer(price: number, usual: number): number | null {
    return price < usual ? price : null;
  }
}
