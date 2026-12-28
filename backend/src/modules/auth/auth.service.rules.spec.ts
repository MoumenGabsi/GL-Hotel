import { describe, expect, it, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service.js';

describe('AuthService rules', () => {
  const baseUser = {
    id: 'u1',
    nom: 'Jean',
    email: 'jean@example.com',
    telephone: '0600000000',
    passwordHash: '',
    role: 'CLIENT' as const,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const make = (overrides?: { users?: any; prisma?: any }) => {
    process.env['JWT_SECRET'] = 'test-secret';
    process.env['JWT_EXPIRES_IN'] = '1h';
    const users = overrides?.users ?? {
      findByEmail: vi.fn(),
      findById: vi.fn(),
      create: vi.fn(),
      toSafeUser: (u: any) => ({ id: u.id, nom: u.nom, email: u.email, telephone: u.telephone, role: u.role, createdAt: u.createdAt, updatedAt: u.updatedAt }),
    };
    const prisma = overrides?.prisma ?? {};
    return { svc: new AuthService(users, prisma), users, prisma };
  };

  it('login returns generic error for unknown email', async () => {
    const { svc, users } = make();
    users.findByEmail.mockResolvedValue(null);
    await expect(svc.login({ email: 'nobody@example.com', motDePasse: 'whatever123' })).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(svc.login({ email: 'nobody@example.com', motDePasse: 'whatever123' })).rejects.toThrow('Identifiants invalides.');
  });

  it('login returns generic error for wrong password', async () => {
    const hash = await bcrypt.hash('correct-password', 4);
    const { svc, users } = make();
    users.findByEmail.mockResolvedValue({ ...baseUser, passwordHash: hash });
    await expect(svc.login({ email: 'jean@example.com', motDePasse: 'wrong-password' })).rejects.toThrow('Identifiants invalides.');
  });

  it('login succeeds with correct password and returns safe user + token', async () => {
    const hash = await bcrypt.hash('correct-password', 4);
    const { svc, users } = make();
    users.findByEmail.mockResolvedValue({ ...baseUser, passwordHash: hash });
    const res = await svc.login({ email: 'jean@example.com', motDePasse: 'correct-password' });
    expect(res.user.email).toBe('jean@example.com');
    expect((res.user as any).passwordHash).toBeUndefined();
    expect(res.tokens.accessToken).toBeTruthy();
  });

  it('forgotPassword returns generic message for unknown email and does not create token', async () => {
    const prisma = { passwordResetToken: { updateMany: vi.fn(), create: vi.fn() } };
    const { svc, users } = make({ prisma });
    users.findByEmail.mockResolvedValue(null);
    const res = await svc.forgotPassword('unknown@example.com');
    expect(res.message).toMatch(/Si un compte existe/);
    expect(prisma.passwordResetToken.create).not.toHaveBeenCalled();
  });

  it('forgotPassword creates a single-use hashed token and logs dev link', async () => {
    const prisma = { passwordResetToken: { updateMany: vi.fn().mockResolvedValue({ count: 0 }), create: vi.fn().mockResolvedValue({}) } };
    const { svc, users } = make({ prisma });
    users.findByEmail.mockResolvedValue({ ...baseUser });
    const res = await svc.forgotPassword('jean@example.com');
    expect(res.message).toMatch(/Si un compte existe/);
    expect(prisma.passwordResetToken.updateMany).toHaveBeenCalledOnce();
    expect(prisma.passwordResetToken.create).toHaveBeenCalledOnce();
    const createArg = prisma.passwordResetToken.create.mock.calls[0][0].data;
    expect(createArg.userId).toBe('u1');
    expect(createArg.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(createArg.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('resetPassword rejects invalid/unknown token', async () => {
    const prisma = { passwordResetToken: { findUnique: vi.fn().mockResolvedValue(null) } };
    const { svc } = make({ prisma });
    await expect(svc.resetPassword('bad-token', 'newpassword123')).rejects.toThrow('Lien de reinitialisation invalide ou expire.');
  });

  it('resetPassword rejects expired token', async () => {
    const prisma = {
      passwordResetToken: {
        findUnique: vi.fn().mockResolvedValue({
          id: 't1', userId: 'u1', usedAt: null, expiresAt: new Date(Date.now() - 1000), user: baseUser,
        }),
      },
    };
    const { svc } = make({ prisma });
    await expect(svc.resetPassword('some-token', 'newpassword123')).rejects.toThrow('Lien de reinitialisation invalide ou expire.');
  });

  it('resetPassword rejects already-used token', async () => {
    const prisma = {
      passwordResetToken: {
        findUnique: vi.fn().mockResolvedValue({
          id: 't1', userId: 'u1', usedAt: new Date(), expiresAt: new Date(Date.now() + 10000), user: baseUser,
        }),
      },
    };
    const { svc } = make({ prisma });
    await expect(svc.resetPassword('some-token', 'newpassword123')).rejects.toThrow('Lien de reinitialisation invalide ou expire.');
  });
});
