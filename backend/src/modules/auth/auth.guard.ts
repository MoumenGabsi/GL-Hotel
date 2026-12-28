import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';

export interface AuthenticatedRequest extends Request {
  user?: { sub: string; email: string; role: string };
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractToken(req);
    if (!token) {
      throw new UnauthorizedException('Session invalide ou expiree.');
    }
    const payload = this.auth.verifyAccessToken(token);
    req.user = payload;
    return true;
  }

  private extractToken(req: Request): string | undefined {
    const cookieToken = (req as Request & { cookies?: Record<string, string> }).cookies?.[
      this.auth.getCookieName()
    ];
    if (cookieToken) return cookieToken;

    const auth = req.headers['authorization'];
    if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
      return auth.slice('Bearer '.length);
    }
    return undefined;
  }
}
