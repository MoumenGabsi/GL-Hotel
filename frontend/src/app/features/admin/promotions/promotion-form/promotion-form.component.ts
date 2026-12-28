import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DiscountType, Promotion } from '../../../../core/models/promotion.model';
import { RoomType } from '../../../../core/models/room.model';
import { PromotionsService } from '../../../../core/services/promotions.service';
import { RoomsService } from '../../../../core/services/rooms.service';
import { TND_ERROR, tndValidators, toMillimes } from '../../../../shared/money';
import { serverMessage } from '../../../../shared/server-message';
import {
  ButtonComponent,
  CheckboxGroupComponent,
  FieldComponent,
  NoticeComponent,
  PageHeaderComponent,
  PanelComponent,
  fieldError,
} from '../../../../shared/ui';

// The server checks the same limits.
const PERCENT_VALIDATORS = [
  Validators.required,
  Validators.min(1),
  Validators.max(99),
  Validators.pattern(/^\d+$/),
];

const datesInOrder = (form: AbstractControl) => {
  const { startsOn, endsOn } = form.value as { startsOn: string; endsOn: string };
  return startsOn && endsOn && endsOn < startsOn ? { order: true } : null;
};

/** Adds a promotion, or changes the one whose id is in the URL. */
@Component({
  selector: 'app-promotion-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ButtonComponent,
    CheckboxGroupComponent,
    FieldComponent,
    NoticeComponent,
    PageHeaderComponent,
    PanelComponent,
  ],
  styleUrl: './promotion-form.component.scss',
  templateUrl: './promotion-form.component.html',
})
export class PromotionFormComponent {
  private readonly promotionsApi = inject(PromotionsService);
  private readonly router = inject(Router);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id');

  protected readonly fieldError = fieldError;
  protected readonly editing = this.id !== null;
  protected readonly types = signal<RoomType[]>([]);
  protected readonly rooms = signal<{ id: number; name: string }[]>([]);
  protected readonly typeIds = signal<number[]>([]);
  protected readonly roomIds = signal<number[]>([]);
  protected readonly loading = signal(this.editing);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  private readonly submitted = signal(false);
  protected readonly nothingChosen = computed(
    () => this.submitted() && !this.typeIds().length && !this.roomIds().length,
  );

  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]],
      discountType: ['percentage' as DiscountType],
      discount: [null as number | null, PERCENT_VALIDATORS],
      startsOn: ['', Validators.required],
      endsOn: ['', Validators.required],
    },
    { validators: datesInOrder },
  );

  constructor() {
    const showError = (error: HttpErrorResponse) => this.errorMessage.set(serverMessage(error));
    const roomsApi = inject(RoomsService);
    roomsApi.types().subscribe({ next: (types) => this.types.set(types), error: showError });
    roomsApi.list().subscribe({
      next: (rooms) =>
        this.rooms.set(
          rooms.map(({ id, number, type }) => ({ id, name: `${number} (${type.name})` })),
        ),
      error: showError,
    });

    const { discountType, discount } = this.form.controls;
    discountType.valueChanges.subscribe((type) => {
      // 10 % must not silently become 10 dinars.
      discount.reset(null, { emitEvent: false });
      discount.setValidators(type === 'percentage' ? PERCENT_VALIDATORS : tndValidators);
      discount.updateValueAndValidity();
    });

    if (this.id === null) return;
    this.promotionsApi.get(Number(this.id)).subscribe({
      next: (promotion) => this.fill(promotion),
      // Still "loading": without the promotion there is nothing to save.
      error: showError,
    });
  }

  protected isPercentage(): boolean {
    return this.form.controls.discountType.value === 'percentage';
  }

  protected discountError(): string {
    return fieldError(
      this.form.controls.discount,
      this.isPercentage() ? 'Enter a whole percentage from 1 to 99.' : TND_ERROR,
    );
  }

  protected endError(): string {
    const { endsOn } = this.form.controls;
    if (endsOn.touched && this.form.hasError('order')) {
      return 'The last night cannot be before the first one.';
    }
    return fieldError(endsOn, 'Last night is required.');
  }

  protected save(): void {
    if (this.saving() || this.loading()) return;
    this.form.markAllAsTouched();
    this.submitted.set(true);
    if (this.form.invalid || this.nothingChosen()) return;

    const { discount, name, ...terms } = this.form.getRawValue();
    const payload = {
      ...terms,
      name: name.trim(),
      discountValue: this.isPercentage() ? discount! : toMillimes(discount!),
      roomIds: this.roomIds(),
      roomTypeIds: this.typeIds(),
    };
    this.saving.set(true);
    this.errorMessage.set('');
    (this.id === null
      ? this.promotionsApi.create(payload)
      : this.promotionsApi.replace(Number(this.id), payload)
    ).subscribe({
      next: () => this.router.navigate(['/admin/promotions']),
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.errorMessage.set(serverMessage(error));
      },
    });
  }

  private fill(promotion: Promotion): void {
    const { name, discountType, discountValue, startsOn, endsOn, rooms, roomTypes } = promotion;
    // First, because changing the type empties the discount.
    this.form.controls.discountType.setValue(discountType);
    this.form.patchValue({
      name,
      discount: discountType === 'percentage' ? discountValue : discountValue / 1000,
      startsOn,
      endsOn,
    });
    this.roomIds.set(rooms.map(({ id }) => id));
    this.typeIds.set(roomTypes.map(({ id }) => id));
    this.loading.set(false);
  }
}
