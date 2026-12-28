import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Promotion } from '../../../../core/models/promotion.model';
import { PromotionsService } from '../../../../core/services/promotions.service';
import { ConfirmDialogComponent } from '../../../../shared/confirm-dialog/confirm-dialog.component';
import { formatDate, hotelToday } from '../../../../shared/hotel-date';
import { formatTnd } from '../../../../shared/money';
import { serverMessage } from '../../../../shared/server-message';
import {
  ButtonComponent,
  EmptyStateComponent,
  IconComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  TableComponent,
} from '../../../../shared/ui';

@Component({
  selector: 'app-promotion-list',
  imports: [
    RouterLink,
    ConfirmDialogComponent,
    ButtonComponent,
    EmptyStateComponent,
    IconComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    TableComponent,
  ],
  styleUrl: './promotion-list.component.scss',
  templateUrl: './promotion-list.component.html',
})
export class PromotionListComponent {
  private readonly promotionsApi = inject(PromotionsService);
  private readonly today = hotelToday();

  protected readonly promotions = signal<Promotion[] | null>(null);
  protected readonly errorMessage = signal('');
  /** The promotion whose deletion is being confirmed. */
  protected readonly toDelete = signal<Promotion | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal('');

  constructor() {
    this.promotionsApi.list().subscribe({
      next: (promotions) => this.promotions.set(promotions),
      error: (error: HttpErrorResponse) => this.errorMessage.set(serverMessage(error)),
    });
  }

  protected discount({ discountType, discountValue }: Promotion): string {
    return discountType === 'percentage'
      ? `${discountValue}% off`
      : `${formatTnd(discountValue)} off`;
  }

  protected nights({ startsOn, endsOn }: Promotion): string {
    return startsOn === endsOn
      ? formatDate(startsOn)
      : `${formatDate(startsOn)} to ${formatDate(endsOn)}`;
  }

  protected status({ startsOn, endsOn }: Promotion): string {
    if (endsOn < this.today) return 'Ended';
    return startsOn > this.today ? 'Upcoming' : 'Active tonight';
  }

  protected covered({ roomTypes, rooms }: Promotion): string {
    const parts = roomTypes.map(({ name }) => `${name} rooms`);
    if (rooms.length) {
      const numbers = rooms.map(({ number }) => number).join(', ');
      parts.push(`${rooms.length === 1 ? 'Room' : 'Rooms'} ${numbers}`);
    }
    // Its only rooms may have been deleted since.
    return parts.join(', ') || 'No room any more';
  }

  protected askToDelete(promotion: Promotion): void {
    this.deleteError.set('');
    this.toDelete.set(promotion);
  }

  protected deletePromotion({ id }: Promotion): void {
    if (this.deleting()) return;
    this.deleting.set(true);
    this.deleteError.set('');
    this.promotionsApi.remove(id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.toDelete.set(null);
        this.promotions.update((all) => all?.filter((other) => other.id !== id) ?? null);
      },
      error: (error: HttpErrorResponse) => {
        this.deleting.set(false);
        this.deleteError.set(serverMessage(error));
      },
    });
  }
}
