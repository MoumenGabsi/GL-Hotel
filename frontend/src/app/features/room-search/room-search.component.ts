import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, Subject, catchError, map, merge, switchMap } from 'rxjs';
import { AvailableRoom, StaySearch } from '../../core/models/availability.model';
import { AvailabilityService } from '../../core/services/availability.service';
import { addDays, formatDate, hotelToday, nightCount } from '../../shared/hotel-date';
import { serverMessage } from '../../shared/server-message';
import {
  ButtonComponent,
  EmptyStateComponent,
  FieldComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  PanelComponent,
  PhotoComponent,
  PriceComponent,
  fieldError,
} from '../../shared/ui';

// The server checks the same limits.
const MAX_NIGHTS = 30;

const validStay = (form: AbstractControl) => {
  const { checkIn, checkOut } = form.value as { checkIn: string; checkOut: string };
  if (!checkIn || !checkOut) return null;
  const nights = nightCount(checkIn, checkOut);
  if (nights < 1) return { stay: 'Departure must be after arrival.' };
  return nights > MAX_NIGHTS ? { stay: `A stay can last at most ${MAX_NIGHTS} nights.` } : null;
};

/** Finds the rooms free on given dates. The search is in the URL, so it survives a reload or going back. */
@Component({
  selector: 'app-room-search',
  imports: [
    ReactiveFormsModule,
    ButtonComponent,
    EmptyStateComponent,
    FieldComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    PanelComponent,
    PhotoComponent,
    PriceComponent,
  ],
  styleUrl: './room-search.component.scss',
  templateUrl: './room-search.component.html',
})
export class RoomSearchComponent {
  private readonly availabilityApi = inject(AvailabilityService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  /** The same dates searched again: the URL does not change, so the router says nothing. */
  private readonly again = new Subject<void>();

  protected readonly today = hotelToday();
  protected readonly fieldError = fieldError;
  protected readonly searching = signal(false);
  protected readonly errorMessage = signal('');
  /** The last finished search, with what it found. */
  protected readonly result = signal<{ search: StaySearch; rooms: AvailableRoom[] } | null>(null);
  protected readonly nights = computed(() => {
    const search = this.result()?.search;
    const count = search ? nightCount(search.checkIn, search.checkOut) : 0;
    return `${count} ${count === 1 ? 'night' : 'nights'}`;
  });
  protected readonly summary = computed(() => {
    const { search, rooms } = this.result()!;
    const found = `${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'} available`;
    return `${found}, ${formatDate(search.checkIn)} to ${formatDate(search.checkOut)}`;
  });

  protected readonly form = inject(FormBuilder).group(
    {
      checkIn: [
        '',
        [
          Validators.required,
          ({ value }: AbstractControl<string>) => (value < this.today ? { past: true } : null),
        ],
      ],
      checkOut: ['', Validators.required],
      guests: [
        1 as number | null,
        [Validators.required, Validators.min(1), Validators.max(100), Validators.pattern(/^\d+$/)],
      ],
    },
    { validators: validStay },
  );

  constructor() {
    merge(this.route.queryParamMap, this.again.pipe(map(() => this.route.snapshot.queryParamMap)))
      .pipe(
        switchMap((params) => {
          this.errorMessage.set('');
          this.result.set(null);
          this.searching.set(false);
          if (!params.has('checkIn')) return EMPTY;

          this.form.setValue({
            checkIn: params.get('checkIn'),
            checkOut: params.get('checkOut') ?? '',
            guests: Number(params.get('guests') ?? 1),
          });
          this.form.markAllAsTouched();
          if (this.form.invalid) return EMPTY;

          const search = this.form.getRawValue() as StaySearch;
          this.searching.set(true);
          return this.availabilityApi.search(search).pipe(
            switchMap((rooms) => [{ search, rooms }]),
            // Caught here, so the next search still works.
            catchError((error: HttpErrorResponse) => {
              this.searching.set(false);
              this.errorMessage.set(serverMessage(error));
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.searching.set(false);
        this.result.set(result);
      });
  }

  protected earliestDeparture(): string {
    return addDays(this.form.value.checkIn || this.today, 1);
  }

  protected departureError(): string {
    const { checkOut } = this.form.controls;
    const stay = this.form.getError('stay') as string | null;
    return (checkOut.touched && stay) || fieldError(checkOut, 'Departure is required.');
  }

  protected amenities(room: AvailableRoom): string {
    return room.amenities.map(({ name }) => name).join(', ');
  }

  protected guests({ capacity }: AvailableRoom): string {
    return capacity === 1 ? '1 guest' : `Up to ${capacity} guests`;
  }

  /** The total to pay, only when promotions lower it. */
  protected offer({ stay }: AvailableRoom): number | null {
    return stay.totalMillimes < stay.usualTotalMillimes ? stay.totalMillimes : null;
  }

  protected search(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const url = this.router.createUrlTree([], {
      relativeTo: this.route,
      queryParams: this.form.getRawValue(),
    });
    if (this.router.serializeUrl(url) === this.router.url) this.again.next();
    else void this.router.navigateByUrl(url);
  }
}
