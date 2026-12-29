import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RoomStatus, RoomWithStatus } from '../../../core/models/room-status.model';
import { RoomStatusService } from '../../../core/services/room-status.service';
import { serverMessage } from '../../../shared/server-message';
import {
  BadgeComponent,
  ButtonComponent,
  EmptyStateComponent,
  IconComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  TableComponent,
} from '../../../shared/ui';

const STATUSES = {
  free: { label: 'Free', tone: 'success' },
  occupied: { label: 'Occupied', tone: 'neutral' },
  to_clean: { label: 'To clean', tone: 'attention' },
} as const;

/** Every room with its state right now, for the staff. */
@Component({
  selector: 'app-room-status',
  imports: [
    RouterLink,
    BadgeComponent,
    ButtonComponent,
    EmptyStateComponent,
    IconComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    TableComponent,
  ],
  styleUrl: './room-status.component.scss',
  templateUrl: './room-status.component.html',
})
export class RoomStatusComponent {
  private readonly statusApi = inject(RoomStatusService);

  protected readonly statuses = STATUSES;
  protected readonly rooms = signal<RoomWithStatus[] | null>(null);
  protected readonly counts = computed(() =>
    (Object.keys(STATUSES) as RoomStatus[]).map((status) => ({
      status,
      label: STATUSES[status].label,
      count: this.rooms()?.filter((room) => room.status === status).length ?? 0,
    })),
  );
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly refreshing = signal(false);
  /** The room being changed. */
  protected readonly busyId = signal<number | null>(null);

  constructor() {
    this.load();
  }

  protected refresh(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    this.load();
  }

  protected mark(room: RoomWithStatus, state: 'clean' | 'to-clean'): void {
    if (this.busyId() !== null) return;
    this.busyId.set(room.id);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.statusApi.mark(room.id, state).subscribe({
      next: (changed) => {
        this.busyId.set(null);
        this.successMessage.set(
          state === 'clean'
            ? `Room ${changed.number} is now free.`
            : `Room ${changed.number} is waiting to be cleaned.`,
        );
        this.rooms.update(
          (rooms) => rooms?.map((other) => (other.id === changed.id ? changed : other)) ?? null,
        );
      },
      error: (error: HttpErrorResponse) => {
        this.busyId.set(null);
        this.errorMessage.set(serverMessage(error));
        // Refused because a colleague changed the room first: show its real state.
        if (error.status === 409 || error.status === 404) this.load();
      },
    });
  }

  private load(): void {
    this.refreshing.set(true);
    this.statusApi.list().subscribe({
      next: (rooms) => {
        this.refreshing.set(false);
        this.rooms.set(rooms);
      },
      error: (error: HttpErrorResponse) => {
        this.refreshing.set(false);
        this.errorMessage.set(serverMessage(error));
      },
    });
  }
}
