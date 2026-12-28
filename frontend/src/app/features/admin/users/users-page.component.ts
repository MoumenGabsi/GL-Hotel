import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { type Role, ROLES, ROLE_LABELS, type User } from '../../../core/models/auth.model';
import { AuthService } from '../../../core/services/auth.service';
import { UsersService } from '../../../core/services/users.service';
import { serverMessage } from '../../../shared/server-message';
import {
  EmptyStateComponent,
  LoadingComponent,
  NoticeComponent,
  PageHeaderComponent,
  TableComponent,
} from '../../../shared/ui';

@Component({
  selector: 'app-users-page',
  imports: [
    EmptyStateComponent,
    LoadingComponent,
    NoticeComponent,
    PageHeaderComponent,
    TableComponent,
  ],
  styleUrl: './users-page.component.scss',
  template: `
    <app-page-header
      heading="Users and roles"
      summary="Guests, receptionists and administrators. Only an administrator can change a role."
    />

    @if (error()) {
      <app-notice>{{ error() }}</app-notice>
    }
    @if (notice()) {
      <app-notice tone="success">{{ notice() }}</app-notice>
    }

    @if (loading()) {
      <app-loading label="Loading accounts..." />
    } @else if (users(); as list) {
      @if (list.length) {
        <app-table>
          <table>
            <thead>
              <tr>
                <th scope="col">Guest / staff</th>
                <th scope="col">Email</th>
                <th scope="col">Phone</th>
                <th scope="col">Role</th>
              </tr>
            </thead>
            <tbody>
              @for (person of list; track person.id) {
                <tr>
                  <td class="name">{{ person.nom }}</td>
                  <td data-label="Email">{{ person.email }}</td>
                  <td data-label="Phone">{{ person.telephone || '—' }}</td>
                  <td data-label="Role">
                    <label class="sr-only" [for]="'role-' + person.id">
                      Role for {{ person.nom }}
                    </label>
                    <select
                      #select
                      [id]="'role-' + person.id"
                      class="role-select"
                      [disabled]="person.id === auth.user()?.id || busyId() === person.id"
                      (change)="changeRole(person, select.value, select)"
                    >
                      @for (role of roles; track role) {
                        <option [value]="role" [selected]="role === person.role">
                          {{ labels[role] }}
                        </option>
                      }
                    </select>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </app-table>
      } @else {
        <app-empty-state heading="No accounts yet" />
      }
    }
  `,
})
export class UsersPageComponent {
  protected readonly auth = inject(AuthService);
  private readonly usersService = inject(UsersService);

  protected readonly roles = ROLES;
  protected readonly labels = ROLE_LABELS;

  protected readonly users = signal<User[] | null>(null);
  protected readonly loading = signal(true);
  protected readonly busyId = signal<number | null>(null);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  constructor() {
    this.usersService.list().subscribe({
      next: (list) => {
        this.users.set(list);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(serverMessage(err));
        this.loading.set(false);
      },
    });
  }

  protected changeRole(person: User, value: string, select: HTMLSelectElement): void {
    const role = value as Role;
    if (role === person.role) return;

    this.error.set('');
    this.notice.set('');
    this.busyId.set(person.id);
    this.usersService.setRole(person.id, role).subscribe({
      next: (res) => {
        this.users.update(
          (list) => list?.map((user) => (user.id === res.user.id ? res.user : user)) ?? null,
        );
        this.notice.set(`${res.user.nom} is now ${ROLE_LABELS[res.user.role]}.`);
        this.busyId.set(null);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(serverMessage(err));
        // Put the selector back to the role the server still has.
        select.value = person.role;
        this.busyId.set(null);
      },
    });
  }
}
