import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '../../database/entities/index.js';
import { AuthGuard, type AuthenticatedRequest } from './auth.guard.js';

const AllowedRoles = Reflector.createDecorator<UserRole[]>();

/** Runs after AuthGuard, which sets `req.user`. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const allowed =
      this.reflector.get(AllowedRoles, context.getHandler()) ??
      this.reflector.get(AllowedRoles, context.getClass());
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user || !allowed?.includes(user.role)) {
      throw new ForbiddenException('You are not allowed to do this.');
    }
    return true;
  }
}

/** For a route: only logged-in users with one of these roles get through. */
export const RequireRole = (...roles: UserRole[]) =>
  applyDecorators(AllowedRoles(roles), UseGuards(AuthGuard, RolesGuard));
