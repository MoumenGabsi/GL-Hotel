import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, forkJoin, map, merge, switchMap } from 'rxjs';
import { Amenity } from '../../core/models/amenity.model';
import { AvailableRoom, RoomFilters, StaySearch } from '../../core/models/availability.model';
import { RoomType } from '../../core/models/room.model';
import { AmenitiesService } from '../../core/services/amenities.service';
import { AuthService } from '../../core/services/auth.service';
import { AvailabilityService } from '../../core/services/availability.service';
import { RoomsService } from '../../core/services/rooms.service';
import { addDays, formatDate, hotelToday, nightCount } from '../../shared/hotel-date';
import { formatTnd, toMillimes } from '../../shared/money';
import { serverMessage } from '../../shared/server-message';
import {
  ButtonComponent,
  CheckboxGroupComponent,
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

// Unlike the price of a room, a limit can be left empty, or 0.
const priceLimit = [
  Validators.min(0),
  Validators.max(2_147_483),
  Validators.pattern(/^\d+(\.\d{1,3})?$/),
];

const validRange = (form: AbstractControl) => {
  const { minPrice, maxPrice } = form.value as Record<string, number | null>;
  return minPrice !== null && maxPrice !== null && minPrice > maxPrice ? { range: true } : null;
};

/** Finds the rooms free on given dates, then filters them. Both are in the URL, so they survive a reload or going back. */
@Component({
  selector: 'app-room-search',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ButtonComponent,
    CheckboxGroupComponent,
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
  private readonly roomsApi = inject(RoomsService);
  private readonly amenitiesApi = inject(AmenitiesService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  /** The same dates searched again: the URL does not change, so the router says nothing. */
  private readonly again = new Subject<void>();

  protected readonly auth = inject(AuthService);
  protected readonly today = hotelToday();
  protected readonly fieldError = fieldError;
  protected readonly searching = signal(false);
  protected readonly errorMessage = signal('');
  /** The last finished search, with what it found. */
  protected readonly result = signal<{
    search: StaySearch;
    rooms: AvailableRoom[];
    filtered: boolean;
  } | null>(null);
  /** The filters only appear once there is a search to filter. */
  protected readonly filterable = signal(false);
  protected readonly types = signal<RoomType[]>([]);
  protected readonly amenityOptions = signal<Amenity[]>([]);
  protected readonly optionsError = signal('');
  protected readonly priceError = 'Enter an amount of 0 or more, with at most 3 decimals.';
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
  protected readonly filterForm = inject(FormBuilder).group(
    {
      minPrice: [null as number | null, priceLimit],
      maxPrice: [null as number | null, priceLimit],
      typeId: [null as number | null],
    },
    { validators: validRange },
  );
  protected readonly amenityIds = signal<number[]>([]);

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
          const number = (name: string) => (params.has(name) ? Number(params.get(name)) : null);
          this.filterForm.setValue({
            minPrice: number('minPrice'),
            maxPrice: number('maxPrice'),
            typeId: number('type'),
          });
          this.amenityIds.set(params.getAll('amenity').map(Number));
          this.form.markAllAsTouched();
          this.filterForm.markAllAsTouched();
          if (this.form.invalid) return EMPTY;
          this.showFilters();
          if (this.filterForm.invalid) return EMPTY;

          const search = this.form.getRawValue() as StaySearch;
          const filters = this.filters();
          const filtered = Object.keys(filters).length > 0;
          this.searching.set(true);
          return this.availabilityApi.search(search, filters).pipe(
            switchMap((rooms) => [{ search, rooms, filtered }]),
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

  protected maxPriceError(): string {
    const { maxPrice } = this.filterForm.controls;
    const range = maxPrice.touched && this.filterForm.hasError('range');
    return (
      fieldError(maxPrice, this.priceError) ||
      (range ? 'The highest price cannot be below the lowest.' : '')
    );
  }

  protected perNight({ stay }: AvailableRoom): string {
    const { checkIn, checkOut } = this.result()!.search;
    return formatTnd(Math.round(stay.totalMillimes / nightCount(checkIn, checkOut)));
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

  protected resetFilters(): void {
    this.filterForm.reset();
    this.amenityIds.set([]);
    this.search();
  }

  /** Both forms lead here: new dates keep the filters, and new filters keep the dates. */
  protected search(): void {
    this.form.markAllAsTouched();
    this.filterForm.markAllAsTouched();
    if (this.form.invalid || this.filterForm.invalid) return;
    const { minPrice, maxPrice, typeId } = this.filterForm.getRawValue();
    const url = this.router.createUrlTree([], {
      relativeTo: this.route,
      // The router leaves out those that are null or empty.
      queryParams: {
        ...this.form.getRawValue(),
        minPrice,
        maxPrice,
        type: typeId,
        amenity: this.amenityIds(),
      },
    });
    if (this.router.serializeUrl(url) === this.router.url) this.again.next();
    else void this.router.navigateByUrl(url);
  }

  private filters(): RoomFilters {
    const { minPrice, maxPrice, typeId } = this.filterForm.getRawValue();
    const amenityIds = this.amenityIds();
    return {
      ...(minPrice !== null && { minPriceMillimes: toMillimes(minPrice) }),
      ...(maxPrice !== null && { maxPriceMillimes: toMillimes(maxPrice) }),
      ...(typeId !== null && { typeId }),
      ...(amenityIds.length && { amenityIds }),
    };
  }

  private showFilters(): void {
    if (this.filterable()) return;
    this.filterable.set(true);
    forkJoin({ types: this.roomsApi.types(), amenities: this.amenitiesApi.list() }).subscribe({
      next: ({ types, amenities }) => {
        this.types.set(types);
        this.amenityOptions.set(amenities);
      },
      // The search itself still works.
      error: () => this.optionsError.set('The room types and amenities could not be loaded.'),
    });
  }
}
