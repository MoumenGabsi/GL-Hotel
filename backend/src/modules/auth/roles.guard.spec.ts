import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '../../database/entities/index.js';
import { RequireRole, RolesGuard } from './roles.guard.js';

class AdminOnly {
  @RequireRole(UserRole.Admin)
  handle(this: void) {}
}

@RequireRole(UserRole.Receptionist, UserRole.Admin)
class StaffOnly {
  handle(this: void) {}

  @RequireRole(UserRole.Client)
  clientHandle(this: void) {}
}

const guard = new RolesGuard(new Reflector());

function context(
  handler: (this: void) => void,
  controller: object,
  role?: UserRole,
): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({
      getRequest: () => ({ user: role ? { role } : undefined }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  it('allows only the roles named on a handler', () => {
    const handler = AdminOnly.prototype.handle;
    expect(() =>
      guard.canActivate(context(handler, AdminOnly, UserRole.Admin)),
    ).not.toThrow();
    expect(() =>
      guard.canActivate(context(handler, AdminOnly, UserRole.Receptionist)),
    ).toThrow(ForbiddenException);
    expect(() =>
      guard.canActivate(context(handler, AdminOnly, UserRole.Client)),
    ).toThrow(ForbiddenException);
  });

  it('reads roles set on a controller class', () => {
    const handler = StaffOnly.prototype.handle;
    expect(() =>
      guard.canActivate(context(handler, StaffOnly, UserRole.Admin)),
    ).not.toThrow();
    expect(() =>
      guard.canActivate(context(handler, StaffOnly, UserRole.Receptionist)),
    ).not.toThrow();
    expect(() =>
      guard.canActivate(context(handler, StaffOnly, UserRole.Client)),
    ).toThrow(ForbiddenException);
  });

  it('lets a handler override the controller roles', () => {
    const handler = StaffOnly.prototype.clientHandle;
    expect(() =>
      guard.canActivate(context(handler, StaffOnly, UserRole.Client)),
    ).not.toThrow();
    expect(() =>
      guard.canActivate(context(handler, StaffOnly, UserRole.Admin)),
    ).toThrow(ForbiddenException);
  });

  it('refuses when there is no authenticated user', () => {
    expect(() =>
      guard.canActivate(context(AdminOnly.prototype.handle, AdminOnly)),
    ).toThrow(ForbiddenException);
  });
});
