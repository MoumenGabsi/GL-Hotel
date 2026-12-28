import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AmenityUsage } from '../../../core/models/amenity.model';
import { AmenitiesService } from '../../../core/services/amenities.service';
import { ConfirmDialogComponent } from '../../../shared/confirm-dialog/confirm-dialog.component';
import { serverMessage } from '../../../shared/server-message';
import {
  ButtonComponent,
  EmptyStateComponent,
  FieldComponent,
  IconComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  PanelComponent,
  TableComponent,
  fieldError,
} from '../../../shared/ui';

/** Adds, renames and deletes the amenities that rooms can have. */
@Component({
  selector: 'app-amenities',
  imports: [
    ReactiveFormsModule,
    ConfirmDialogComponent,
    ButtonComponent,
    EmptyStateComponent,
    FieldComponent,
    IconComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    PanelComponent,
    TableComponent,
  ],
  styleUrl: './amenities.component.scss',
  templateUrl: './amenities.component.html',
})
export class AmenitiesComponent {
  private readonly amenitiesApi = inject(AmenitiesService);
  private readonly fb = inject(FormBuilder);

  protected readonly fieldError = fieldError;
  protected readonly amenities = signal<AmenityUsage[] | null>(null);
  protected readonly errorMessage = signal('');

  protected readonly addForm = this.nameForm();
  protected readonly adding = signal(false);
  protected readonly addError = signal('');

  /** The amenity whose name is being changed. */
  protected readonly renamed = signal<AmenityUsage | null>(null);
  protected readonly renameForm = this.nameForm();
  protected readonly renaming = signal(false);
  protected readonly renameError = signal('');
  private readonly renameInput = viewChild<ElementRef<HTMLInputElement>>('renameInput');

  /** The amenity whose deletion is being confirmed. */
  protected readonly toDelete = signal<AmenityUsage | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal('');

  constructor() {
    this.amenitiesApi.list().subscribe({
      next: (amenities) => this.amenities.set(amenities),
      error: (error: HttpErrorResponse) => this.errorMessage.set(serverMessage(error)),
    });
    effect(() => this.renameInput()?.nativeElement.focus());
  }

  protected usage({ roomCount }: AmenityUsage): string {
    return `${roomCount} ${roomCount === 1 ? 'room' : 'rooms'}`;
  }

  protected add(): void {
    if (this.adding()) return;
    this.addForm.markAllAsTouched();
    this.addError.set('');
    if (this.addForm.invalid) return;
    this.adding.set(true);
    this.amenitiesApi.create(this.addForm.getRawValue().name).subscribe({
      next: (amenity) => {
        this.adding.set(false);
        this.addForm.reset();
        this.replace(amenity);
      },
      error: (error: HttpErrorResponse) => {
        this.adding.set(false);
        this.addError.set(serverMessage(error));
      },
    });
  }

  protected startRenaming(amenity: AmenityUsage): void {
    this.renameError.set('');
    this.renameForm.reset({ name: amenity.name });
    this.renamed.set(amenity);
  }

  protected rename({ id }: AmenityUsage): void {
    if (this.renaming()) return;
    this.renameForm.markAllAsTouched();
    this.renameError.set('');
    if (this.renameForm.invalid) return;
    this.renaming.set(true);
    this.amenitiesApi.rename(id, this.renameForm.getRawValue().name).subscribe({
      next: (amenity) => {
        this.renaming.set(false);
        this.renamed.set(null);
        this.replace(amenity);
      },
      error: (error: HttpErrorResponse) => {
        this.renaming.set(false);
        this.renameError.set(serverMessage(error));
      },
    });
  }

  protected askToDelete(amenity: AmenityUsage): void {
    this.deleteError.set('');
    this.toDelete.set(amenity);
  }

  protected deleteAmenity({ id }: AmenityUsage): void {
    if (this.deleting()) return;
    this.deleting.set(true);
    this.deleteError.set('');
    this.amenitiesApi.remove(id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.toDelete.set(null);
        this.amenities.update((all) => all?.filter((other) => other.id !== id) ?? null);
      },
      error: (error: HttpErrorResponse) => {
        this.deleting.set(false);
        this.deleteError.set(serverMessage(error));
      },
    });
  }

  /** Puts a new or renamed amenity at its place in the list. */
  private replace(amenity: AmenityUsage): void {
    this.amenities.update((all) =>
      [...(all ?? []).filter(({ id }) => id !== amenity.id), amenity].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    );
  }

  private nameForm() {
    // The server checks the same limits.
    return this.fb.nonNullable.group({
      name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(50)]],
    });
  }
}
