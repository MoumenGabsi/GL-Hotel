import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ROLE_LABELS, type User } from '../../../core/models/auth.model';
import { StaffService } from '../../../core/services/staff.service';
import { serverMessage } from '../../../shared/server-message';
import {
  ButtonComponent,
  EmptyStateComponent,
  FieldComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  PanelComponent,
  TableComponent,
  fieldError,
} from '../../../shared/ui';

/** Creates receptionist accounts and enables or disables them without deleting history. */
@Component({
  selector: 'app-staff-page',
  imports: [
    ReactiveFormsModule,
    ButtonComponent,
    EmptyStateComponent,
    FieldComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    PanelComponent,
    TableComponent,
  ],
  styleUrl: './staff-page.component.scss',
  templateUrl: './staff-page.component.html',
})
export class StaffPageComponent {
  private readonly staffApi = inject(StaffService);
  private readonly fb = inject(FormBuilder);

  protected readonly fieldError = fieldError;
  protected readonly labels = ROLE_LABELS;
  protected readonly staff = signal<User[] | null>(null);
  protected readonly loading = signal(true);
  protected readonly adding = signal(false);
  protected readonly busyId = signal<number | null>(null);
  protected readonly addError = signal('');
  protected readonly errorMessage = signal('');
  protected readonly notice = signal('');

  protected readonly form = this.fb.nonNullable.group({
    nom: ['', [Validators.required, Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email]],
  });

  constructor() {
    this.staffApi.list().subscribe({
      next: (list) => {
        this.staff.set(list);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.errorMessage.set(serverMessage(err));
        this.loading.set(false);
      },
    });
  }

  protected create(): void {
    if (this.adding()) return;
    this.form.markAllAsTouched();
    this.addError.set('');
    this.notice.set('');
    if (this.form.invalid) return;
    this.adding.set(true);
    this.staffApi.create(this.form.getRawValue()).subscribe({
      next: (res) => {
        this.adding.set(false);
        this.form.reset();
        this.staff.update((list) =>
          [...(list ?? []), res.user].sort((a, b) => a.id - b.id),
        );
        this.notice.set(res.message);
      },
      error: (err: HttpErrorResponse) => {
        this.adding.set(false);
        this.addError.set(serverMessage(err));
      },
    });
  }

  protected toggleStatus(person: User): void {
    if (this.busyId() !== null) return;
    this.errorMessage.set('');
    this.notice.set('');
    this.busyId.set(person.id);
    this.staffApi.setStatus(person.id, !person.isActive).subscribe({
      next: (res) => {
        this.busyId.set(null);
        this.staff.update(
          (list) => list?.map((u) => (u.id === res.user.id ? res.user : u)) ?? null,
        );
        this.notice.set(res.message);
      },
      error: (err: HttpErrorResponse) => {
        this.busyId.set(null);
        this.errorMessage.set(serverMessage(err));
      },
    });
  }
}
