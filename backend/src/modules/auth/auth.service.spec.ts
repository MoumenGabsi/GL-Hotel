import { describe, expect, it } from 'vitest';
import { AuthService } from './auth.service.js';

describe('AuthService (unit)', () => {
  const makeService = () => {
    process.env['JWT_SECRET'] = 'test-secret';
    process.env['JWT_EXPIRES_IN'] = '1h';
    process.env['RESET_TOKEN_TTL_MINUTES'] = '30';
    // Prisma/users are not used by these pure methods.
    return new AuthService({} as never, {} as never);
  };

  it('issues and verifies an access token', () => {
    const svc = makeService();
    const tokens = svc.issueTokens('user-1', 'a@b.com', 'CLIENT');
    expect(tokens.accessToken).toBeTruthy();
    expect(tokens.expiresInSeconds).toBe(3600);
    const payload = svc.verifyAccessToken(tokens.accessToken);
    expect(payload.sub).toBe('user-1');
    expect(payload.email).toBe('a@b.com');
    expect(payload.role).toBe('CLIENT');
  });

  it('rejects an invalid token', () => {
    const svc = makeService();
    expect(() => svc.verifyAccessToken('bad.token.value')).toThrow();
  });

  it('rejects an expired token', async () => {
    process.env['JWT_SECRET'] = 'test-secret';
    process.env['JWT_EXPIRES_IN'] = '1s';
    const svc = new AuthService({} as never, {} as never);
    const tokens = svc.issueTokens('user-1', 'a@b.com', 'CLIENT');
    // Force expiry by waiting 1.1s (kept short) ? alternatively verify throws for garbage.
    await new Promise((r) => setTimeout(r, 1100));
    expect(() => svc.verifyAccessToken(tokens.accessToken)).toThrow();
  }, 5000);

  it('parses duration strings', () => {
    const svc = makeService();
    expect((svc as any).parseExpiresInSeconds('30m')).toBe(1800);
    expect((svc as any).parseExpiresInSeconds('2h')).toBe(7200);
    expect((svc as any).parseExpiresInSeconds('1d')).toBe(86400);
    expect((svc as any).parseExpiresInSeconds('45s')).toBe(45);
    expect((svc as any).parseExpiresInSeconds('3600')).toBe(3600);
  });

  it('builds secure cookie options in production', () => {
    process.env['JWT_SECRET'] = 'test-secret';
    process.env['NODE_ENV'] = 'production';
    const svc = new AuthService({} as never, {} as never);
    const opts = svc.getCookieOptions(60);
    expect(opts.httpOnly).toBe(true);
    expect(opts.secure).toBe(true);
    expect(opts.sameSite).toBe('lax');
    expect(opts.maxAge).toBe(60000);
    process.env['NODE_ENV'] = 'development';
  });
});
