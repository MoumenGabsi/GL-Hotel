import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Room } from '../../../../core/models/room.model';
import { RoomsService } from '../../../../core/services/rooms.service';
import { ConfirmDialogComponent } from '../../../../shared/confirm-dialog/confirm-dialog.component';
import { serverMessage } from '../../../../shared/server-message';
import {
  ButtonComponent,
  EmptyStateComponent,
  IconComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  PhotoComponent,
  TableComponent,
} from '../../../../shared/ui';

@Component({
  selector: 'app-room-list',
  imports: [
    RouterLink,
    ConfirmDialogComponent,
    ButtonComponent,
    EmptyStateComponent,
    IconComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    PhotoComponent,
    TableComponent,
  ],
  styleUrl: './room-list.component.scss',
  templateUrl: './room-list.component.html',
})
export class RoomListComponent {
  private readonly roomsApi = inject(RoomsService);

  protected readonly rooms = signal<Room[] | null>(null);
  protected readonly summary = computed(() => {
    const count = this.rooms()?.length;
    return count ? `${count} ${count === 1 ? 'room' : 'rooms'}` : '';
  });
  protected readonly errorMessage = signal('');
  /** The room whose deletion is being confirmed. */
  protected readonly toDelete = signal<Room | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal('');

  constructor() {
    this.roomsApi.list().subscribe({
      next: (rooms) => this.rooms.set(rooms),
      error: (error: HttpErrorResponse) => this.errorMessage.set(serverMessage(error)),
    });
  }

  protected price(room: Room): string {
    return (room.pricePerNightMillimes / 1000).toFixed(3);
  }

  protected amenities(room: Room): string {
    return room.amenities.map(({ name }) => name).join(', ');
  }

  protected askToDelete(room: Room): void {
    this.deleteError.set('');
    this.toDelete.set(room);
  }

  protected deleteRoom(room: Room): void {
    if (this.deleting()) return;
    this.deleting.set(true);
    this.deleteError.set('');
    this.roomsApi.remove(room.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.toDelete.set(null);
        this.rooms.update((rooms) => rooms?.filter(({ id }) => id !== room.id) ?? null);
      },
      error: (error: HttpErrorResponse) => {
        this.deleting.set(false);
        this.deleteError.set(serverMessage(error));
      },
    });
  }
}
