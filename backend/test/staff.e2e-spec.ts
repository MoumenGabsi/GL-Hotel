import { Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { In, IsNull, type DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import {
  PasswordToken,
  PasswordTokenPurpose,
  Session,
  User,
  UserRole,
} from '../src/database/entities/index.js';
import { seed } from '../src/database/seed.js';
import { createTestDatabase } from './test-database.js';

describe('Staff accounts (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let drop: () => Promise<void>;
  let cookies: Record<UserRole, string>;
  let ids: Record<UserRole, number>;
  let counter = 0;
  const devDatabase = process.env.DB_NAME;
  const seedPassword = 'mot-de-passe-seed';
  const warn = vi
    .spyOn(Logger.prototype, 'warn')
    .mockImplementation(() => undefined);

  beforeAll(async () => {
    const database = await createTestDatabase();
    ({ db, drop } = database);
    process.env.DB_NAME = database.name;
    await seed(db, seedPassword);
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();

    cookies = {} as Record<UserRole, string>;
    ids = {} as Record<UserRole, number>;
    for (const name of ['client', 'reception', 'admin']) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: `${name}@g-hotel.test`, motDePasse: seedPassword })
        .expect(200);
      cookies[res.body.user.role as UserRole] = (
        res.headers['set-cookie'] as unknown as string[]
      )[0].split(';')[0];
      ids[res.body.user.role as UserRole] = res.body.user.id;
    }
  });

  afterAll(async () => {
    warn.mockRestore();
    await app?.close();
    await drop?.();
    if (devDatabase === undefined) delete process.env.DB_NAME;
    else process.env.DB_NAME = devDatabase;
  });

  beforeEach(() => warn.mockClear());

  const api = (
    method: 'get' | 'post' | 'patch',
    path: string,
    body: object = {},
    cookie = cookies.admin,
  ) =>
    request(app.getHttpServer())
      [method](`/api/${path}`)
      .set('Cookie', cookie)
      .send(body);

  const create = (overrides: object = {}, cookie = cookies.admin) =>
    api(
      'post',
      'staff',
      {
        nom: `Réception ${++counter}`,
        email: `rec${counter}@g-hotel.test`,
        ...overrides,
      },
      cookie,
    );

  const status = (id: number, isActive: unknown, cookie = cookies.admin) =>
    api('patch', `staff/${id}/status`, { isActive }, cookie);

  /** In development the expiring invitation link is printed to the logs. */
  const lastInviteToken = (): string => {
    const message = String(warn.mock.lastCall?.[0] ?? '');
    expect(message).toMatch(/\[DEV\] Staff invitation link for .*token=[\w-]+/);
    return /token=([\w-]+)/.exec(message)![1];
  };

  const acceptInvite = async (token: string, password = 'premier-mdp-123') => {
    await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({ token, nouveauMotDePasse: password })
      .expect(200);
    return password;
  };

  it('reserves every staff endpoint to administrators', async () => {
    await api('get', 'staff', {}, '').expect(401);
    await create({}, '').expect(401);
    await status(ids.receptionist, false, '').expect(401);

    for (const role of [UserRole.Client, UserRole.Receptionist]) {
      await api('get', 'staff', {}, cookies[role]).expect(403);
      await create({}, cookies[role]).expect(403);
      await status(ids.receptionist, false, cookies[role]).expect(403);
    }
    await api('get', 'staff').expect(200);
  });

  it('creates a receptionist with a unique email and an expiring hashed invite', async () => {
    const email = `unique${++counter}@g-hotel.test`;
    const res = await create({ nom: '  Amina  ', email }).expect(201);
    expect(res.body.user).toMatchObject({
      nom: 'Amina',
      email,
      role: 'receptionist',
      isActive: true,
      telephone: null,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password|scrypt|token/i);

    const saved = await db.manager.findOneOrFail(User, {
      where: { email },
      select: { id: true, passwordHash: true, createdAt: true },
    });
    expect(saved.passwordHash).toBeNull();
    const token = lastInviteToken();
    const invite = await db.manager.findOneOrFail(PasswordToken, {
      where: { userId: saved.id, purpose: PasswordTokenPurpose.Invite },
      select: { tokenHash: true, expiresAt: true, usedAt: true },
    });
    expect(invite.tokenHash).not.toBe(token);
    expect(invite.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(invite.usedAt).toBeNull();
    expect(invite.expiresAt.getTime()).toBeGreaterThan(Date.now());

    await create({ email: email.toUpperCase() }).expect(409);
  });

  it('refuses invalid details and attempted role or status escalation', async () => {
    const before = await db.manager.countBy(User, {
      role: UserRole.Receptionist,
    });
    await create({ nom: '   ' }).expect(400);
    await create({ email: 'pas-un-email' }).expect(400);
    await create({ nom: 'x'.repeat(121) }).expect(400);
    await create({ role: 'admin' }).expect(400);
    await create({ isActive: false }).expect(400);
    await create({ motDePasse: 'motdepasse123' }).expect(400);
    expect(
      await db.manager.countBy(User, { role: UserRole.Receptionist }),
    ).toBe(before);
  });

  it('lets the invited receptionist choose their password once, before expiry', async () => {
    await create();
    const token = lastInviteToken();
    const password = await acceptInvite(token);

    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: `rec${counter}@g-hotel.test`, motDePasse: password })
      .expect(200);
    expect(login.body.user.role).toBe('receptionist');
    await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({ token, nouveauMotDePasse: 'autre-mdp-456' })
      .expect(400);

    await create();
    const expiring = lastInviteToken();
    const invite = await db.manager.findOneOrFail(PasswordToken, {
      where: { purpose: PasswordTokenPurpose.Invite, usedAt: IsNull() },
      order: { id: 'DESC' },
    });
    await db.manager.update(
      PasswordToken,
      { id: invite.id },
      { expiresAt: new Date(0) },
    );
    await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({ token: expiring, nouveauMotDePasse: 'autre-mdp-456' })
      .expect(400);
  });

  it('closes sessions on deactivation, keeps history, and allows reactivation', async () => {
    await create();
    const email = `rec${counter}@g-hotel.test`;
    const token = lastInviteToken();
    const password = await acceptInvite(token);
    const created = await db.manager.findOneOrFail(User, { where: { email } });

    const first = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, motDePasse: password })
      .expect(200);
    const second = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, motDePasse: password })
      .expect(200);
    const cookieOf = (res: request.Response) =>
      (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    const sessionCookies = [cookieOf(first), cookieOf(second)];

    const disabled = await status(created.id, false).expect(200);
    expect(disabled.body.user).toMatchObject({
      id: created.id,
      isActive: false,
    });
    for (const cookie of sessionCookies) {
      await api('get', 'auth/me', {}, cookie).expect(401);
    }
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, motDePasse: password })
      .expect(401);

    // Sessions are revoked, not deleted, and the account itself is unchanged.
    const sessions = await db.manager.find(Session, {
      where: { userId: created.id },
    });
    expect(sessions).toHaveLength(2);
    expect(sessions.every((s) => s.revokedAt !== null)).toBe(true);
    const kept = await db.manager.findOneOrFail(User, {
      where: { id: created.id },
      select: { createdAt: true, role: true, passwordHash: true },
    });
    expect(kept.createdAt).toEqual(created.createdAt);
    expect(kept.role).toBe(UserRole.Receptionist);
    expect(kept.passwordHash).toMatch(/^scrypt\$/);

    const reactivated = await status(created.id, true).expect(200);
    expect(reactivated.body.user.isActive).toBe(true);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, motDePasse: password })
      .expect(200);
    for (const cookie of sessionCookies) {
      await api('get', 'auth/me', {}, cookie).expect(401);
    }
  });

  it('invalidates a pending invite on deactivation and issues a new one on reactivation', async () => {
    await create();
    const id = (
      await db.manager.findOneOrFail(User, {
        where: { email: `rec${counter}@g-hotel.test` },
        select: { id: true },
      })
    ).id;
    const oldToken = lastInviteToken();

    await status(id, false).expect(200);
    await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({ token: oldToken, nouveauMotDePasse: 'premier-mdp-123' })
      .expect(400);

    warn.mockClear();
    const reactivated = await status(id, true).expect(200);
    expect(reactivated.body.message).toContain('new invitation link');
    const newToken = lastInviteToken();
    expect(newToken).not.toBe(oldToken);
    await acceptInvite(newToken);
  });

  it('lists staff with their status, without password hashes', async () => {
    await create();
    const email = `rec${counter}@g-hotel.test`;
    const id = (
      await db.manager.findOneOrFail(User, {
        where: { email },
        select: { id: true },
      })
    ).id;
    await status(id, false).expect(200);

    const res = await api('get', 'staff').expect(200);
    expect(
      await db.manager.countBy(User, { role: UserRole.Client }),
    ).toBeGreaterThan(0);
    expect(res.body.users).toHaveLength(
      await db.manager.countBy(User, {
        role: In([UserRole.Receptionist, UserRole.Admin]),
      }),
    );
    expect(
      new Set(res.body.users.map((u: { role: string }) => u.role)),
    ).toEqual(new Set(['admin', 'receptionist']));
    expect(
      res.body.users.find((u: { id: number }) => u.id === id),
    ).toMatchObject({
      email,
      isActive: false,
    });
    expect(
      res.body.users.find((u: { id: number }) => u.id === ids.admin),
    ).toMatchObject({
      isActive: true,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password|scrypt/i);
  });

  it('refuses unsafe status changes and invalid bodies', async () => {
    await status(ids.admin, false).expect(400);
    await status(ids.client, false).expect(404);
    await api('patch', `staff/${ids.client}/status`, { isActive: true }).expect(
      404,
    );
    await status(999_999, false).expect(404);
    await api('patch', 'staff/abc/status', { isActive: false }).expect(400);
    await api('patch', `staff/${ids.receptionist}/status`, {}).expect(400);
    await status(ids.receptionist, 'false').expect(400);
    await api('patch', `staff/${ids.receptionist}/status`, {
      isActive: false,
      role: 'client',
    }).expect(400);

    // Promote the seeded client to administrator: an admin cannot disable another admin.
    await api('patch', `users/${ids.client}/role`, { role: 'admin' }).expect(
      200,
    );
    await status(ids.client, false).expect(400);
    expect(
      (await api('get', 'auth/me', {}, cookies[UserRole.Client])).body.user
        .role,
    ).toBe('admin');
  });
});
