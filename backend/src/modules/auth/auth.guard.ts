import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { User } from '../../database/entities/index.js';
import { AuthService, SESSION_COOKIE } from './auth.service.js';

export interface AuthenticatedRequest extends Request {
  user: User;
}

/** Lets a request through only with a live session, and sets `req.user`. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = await this.auth.findSessionUser(readSessionToken(req));
    if (!user) {
      throw new UnauthorizedException('Session invalide ou expirée.');
    }
    req.user = user;
    return true;
  }
}

export function readSessionToken(req: Request): string | undefined {
  const token = (req.cookies as Record<string, unknown> | undefined)?.[
    SESSION_COOKIE
  ];
  return typeof token === 'string' ? token : undefined;
}
