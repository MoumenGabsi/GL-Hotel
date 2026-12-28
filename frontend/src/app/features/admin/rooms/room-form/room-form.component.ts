import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { of, switchMap, tap } from 'rxjs';
import { Amenity } from '../../../../core/models/amenity.model';
import { Room, RoomPhoto, RoomType } from '../../../../core/models/room.model';
import { AmenitiesService } from '../../../../core/services/amenities.service';
import { RoomsService } from '../../../../core/services/rooms.service';
import { ConfirmDialogComponent } from '../../../../shared/confirm-dialog/confirm-dialog.component';
import { TND_ERROR, tndValidators, toMillimes } from '../../../../shared/money';
import { serverMessage } from '../../../../shared/server-message';
import {
  ButtonComponent,
  CheckboxGroupComponent,
  FieldComponent,
  IconComponent,
  NoticeComponent,
  PageHeaderComponent,
  PanelComponent,
  PhotoComponent,
  fieldError,
} from '../../../../shared/ui';

// The server checks the same limits.
const MAX_PHOTOS = 10;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Adds a room, or changes the one whose id is in the URL. */
@Component({
  selector: 'app-room-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ConfirmDialogComponent,
    ButtonComponent,
    CheckboxGroupComponent,
    FieldComponent,
    IconComponent,
    NoticeComponent,
    PageHeaderComponent,
    PanelComponent,
    PhotoComponent,
  ],
  styleUrl: './room-form.component.scss',
  templateUrl: './room-form.component.html',
})
export class RoomFormComponent {
  private readonly roomsApi = inject(RoomsService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  protected readonly fieldError = fieldError;
  protected readonly priceError = TND_ERROR;
  protected readonly photoTypes = PHOTO_TYPES.join(',');
  /** The saved room; null while adding a new one. */
  protected readonly room = signal<Room | null>(null);
  protected readonly types = signal<RoomType[]>([]);
  protected readonly amenities = signal<Amenity[]>([]);
  protected readonly amenityIds = signal<number[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly files = signal<File[]>([]);
  protected readonly filesError = signal('');
  protected readonly photoToDelete = signal<RoomPhoto | null>(null);
  protected readonly deletingPhoto = signal(false);
  protected readonly photoError = signal('');

  protected readonly form = inject(FormBuilder).group({
    number: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(20)]],
    typeId: [null as number | null, Validators.required],
    capacity: [
      null as number | null,
      [Validators.required, Validators.min(1), Validators.max(100), Validators.pattern(/^\d+$/)],
    ],
    description: ['', Validators.maxLength(2000)],
    price: [null as number | null, tndValidators],
  });

  constructor() {
    const showError = (error: HttpErrorResponse) => this.errorMessage.set(serverMessage(error));
    this.roomsApi.types().subscribe({ next: (types) => this.types.set(types), error: showError });
    inject(AmenitiesService)
      .list()
      .subscribe({ next: (amenities) => this.amenities.set(amenities), error: showError });

    const id = inject(ActivatedRoute).snapshot.paramMap.get('id');
    if (id === null) return;
    this.loading.set(true);
    this.roomsApi.get(Number(id)).subscribe({
      next: (room) => {
        this.room.set(room);
        this.form.setValue({
          number: room.number,
          typeId: room.type.id,
          capacity: room.capacity,
          description: room.description,
          price: room.pricePerNightMillimes / 1000,
        });
        this.amenityIds.set(room.amenities.map(({ id }) => id));
        this.loading.set(false);
      },
      // Still "loading": without the room there is nothing to save.
      error: showError,
    });
  }

  protected chooseFiles(input: HTMLInputElement): void {
    const files = [...(input.files ?? [])];
    let error = '';
    if (files.some(({ type }) => !PHOTO_TYPES.includes(type))) {
      error = 'Photos must be JPEG, PNG or WebP images.';
    } else if (files.some(({ size }) => size > MAX_PHOTO_BYTES)) {
      error = 'Each photo can be at most 5 MB.';
    } else if (files.length + (this.room()?.photos.length ?? 0) > MAX_PHOTOS) {
      error = `A room can have at most ${MAX_PHOTOS} photos.`;
    }
    if (error) input.value = '';
    this.filesError.set(error);
    this.files.set(error ? [] : files);
  }

  protected save(): void {
    if (this.saving() || this.loading()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const { number, typeId, capacity, description, price } = this.form.getRawValue();
    const payload = {
      number: number!.trim(),
      typeId: typeId!,
      capacity: capacity!,
      description: description!.trim(),
      pricePerNightMillimes: toMillimes(price!),
      amenityIds: this.amenityIds(),
    };
    const current = this.room();
    this.saving.set(true);
    this.errorMessage.set('');
    (current ? this.roomsApi.update(current.id, payload) : this.roomsApi.create(payload))
      .pipe(
        tap((room) => {
          // If the photos then fail, saving again must not add a second room.
          this.room.set(room);
          if (!current) this.location.replaceState(`/admin/rooms/${room.id}/edit`);
        }),
        switchMap((room) =>
          this.files().length ? this.roomsApi.addPhotos(room.id, this.files()) : of(room),
        ),
      )
      .subscribe({
        next: () => this.router.navigate(['/admin/rooms']),
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          const photosFailed = error.url?.endsWith('/photos');
          this.errorMessage.set(
            (photosFailed ? 'The room was saved, but not its new photos. ' : '') +
              serverMessage(error),
          );
        },
      });
  }

  protected askToDeletePhoto(photo: RoomPhoto): void {
    this.photoError.set('');
    this.photoToDelete.set(photo);
  }

  protected deletePhoto(photo: RoomPhoto): void {
    if (this.deletingPhoto()) return;
    this.deletingPhoto.set(true);
    this.photoError.set('');
    this.roomsApi.removePhoto(this.room()!.id, photo.id).subscribe({
      next: () => {
        this.deletingPhoto.set(false);
        this.photoToDelete.set(null);
        this.room.update(
          (room) => room && { ...room, photos: room.photos.filter(({ id }) => id !== photo.id) },
        );
      },
      error: (error: HttpErrorResponse) => {
        this.deletingPhoto.set(false);
        this.photoError.set(serverMessage(error));
      },
    });
  }
}
