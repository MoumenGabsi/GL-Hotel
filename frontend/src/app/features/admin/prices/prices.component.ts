import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { Room, RoomType } from '../../../core/models/room.model';
import { RoomsService } from '../../../core/services/rooms.service';
import { ConfirmDialogComponent } from '../../../shared/confirm-dialog/confirm-dialog.component';
import { TND_ERROR, formatTnd, tndValidators, toMillimes } from '../../../shared/money';
import { serverMessage } from '../../../shared/server-message';
import {
  ButtonComponent,
  FieldComponent,
  IconComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  TableComponent,
  fieldError,
} from '../../../shared/ui';

interface TypePrices {
  type: RoomType;
  roomCount: number;
  lowest: number;
  highest: number;
}

/** Gives all the rooms of a type the same price. A single room is priced on its own form. */
@Component({
  selector: 'app-prices',
  imports: [
    ReactiveFormsModule,
    ConfirmDialogComponent,
    ButtonComponent,
    FieldComponent,
    IconComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    TableComponent,
  ],
  styleUrl: './prices.component.scss',
  templateUrl: './prices.component.html',
})
export class PricesComponent {
  private readonly roomsApi = inject(RoomsService);

  protected readonly fieldError = fieldError;
  protected readonly priceError = TND_ERROR;
  private readonly loaded = signal<{ types: RoomType[]; rooms: Room[] } | null>(null);
  protected readonly prices = computed(() => {
    const loaded = this.loaded();
    return loaded && loaded.types.map((type) => pricesOf(type, loaded.rooms));
  });
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  /** The type whose price is being changed. */
  protected readonly edited = signal<TypePrices | null>(null);
  protected readonly price = new FormControl<number | null>(null, tndValidators);
  private readonly priceInput = viewChild<ElementRef<HTMLInputElement>>('priceInput');
  /** The new price, in millimes, while it is being confirmed. */
  protected readonly toConfirm = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly saveError = signal('');

  constructor() {
    this.load();
    effect(() => this.priceInput()?.nativeElement.focus());
  }

  protected rooms(count: number): string {
    return `${count} ${count === 1 ? 'room' : 'rooms'}`;
  }

  protected range({ roomCount, lowest, highest }: TypePrices): string {
    if (!roomCount) return '';
    return lowest === highest
      ? formatTnd(lowest)
      : `${(lowest / 1000).toFixed(3)} to ${formatTnd(highest)}`;
  }

  protected edit(row: TypePrices): void {
    this.successMessage.set('');
    // Rooms with different prices have no common one to start from.
    this.price.reset(row.lowest === row.highest ? row.lowest / 1000 : null);
    this.edited.set(row);
  }

  protected askToConfirm(): void {
    this.price.markAsTouched();
    if (this.price.invalid) return;
    this.saveError.set('');
    this.toConfirm.set(toMillimes(this.price.value!));
  }

  protected question({ roomCount }: TypePrices, millimes: number): string {
    return (
      `${this.rooms(roomCount)} of this type will cost ${formatTnd(millimes)} per night, ` +
      `replacing any price set on a single room. Reservations already made keep theirs.`
    );
  }

  protected save({ type }: TypePrices, millimes: number): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.saveError.set('');
    this.roomsApi.setTypePrice(type.id, millimes).subscribe({
      next: (updatedRooms) => {
        this.saving.set(false);
        this.toConfirm.set(null);
        this.edited.set(null);
        this.successMessage.set(
          `${type.name}: ${this.rooms(updatedRooms)} now at ${formatTnd(millimes)} per night.`,
        );
        this.load();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.saveError.set(serverMessage(error));
      },
    });
  }

  private load(): void {
    forkJoin({ types: this.roomsApi.types(), rooms: this.roomsApi.list() }).subscribe({
      next: (loaded) => this.loaded.set(loaded),
      error: (error: HttpErrorResponse) => this.errorMessage.set(serverMessage(error)),
    });
  }
}

function pricesOf(type: RoomType, rooms: Room[]): TypePrices {
  const prices = rooms
    .filter((room) => room.type.id === type.id)
    .map(({ pricePerNightMillimes }) => pricePerNightMillimes);
  return {
    type,
    roomCount: prices.length,
    lowest: Math.min(...prices),
    highest: Math.max(...prices),
  };
}
