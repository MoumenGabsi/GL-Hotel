import { Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import {
  PasswordToken,
  Session,
  User,
} from '../src/database/entities/index.js';
import { seed } from '../src/database/seed.js';
import { createTestDatabase } from './test-database.js';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let drop: () => Promise<void>;
  let counter = 0;
  let account: {
    nom: string;
    email: string;
    telephone: string;
    motDePasse: string;
  };
  const devDatabase = process.env.DB_NAME;
  const warn = vi
    .spyOn(Logger.prototype, 'warn')
    .mockImplementation(() => undefined);

  beforeAll(async () => {
    const database = await createTestDatabase();
    ({ db, drop } = database);
    process.env.DB_NAME = database.name;
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await drop?.();
    if (devDatabase === undefined) delete process.env.DB_NAME;
    else process.env.DB_NAME = devDatabase;
  });

  beforeEach(() => {
    warn.mockClear();
    counter += 1;
    account = {
      nom: 'Jean Test',
      email: `jean${counter}@g-hotel.test`,
      telephone: '+216 20 000 000',
      motDePasse: 'motdepasse123',
    };
  });

  const post = (path: string, body: object = {}, cookie = '') =>
    request(app.getHttpServer())
      .post(`/api/auth/${path}`)
      .set('Cookie', cookie)
      .send(body);
  const me = (cookie: string) =>
    request(app.getHttpServer()).get('/api/auth/me').set('Cookie', cookie);
  const setCookie = (res: request.Response): string =>
    (res.headers['set-cookie'] as unknown as string[])[0];
  const cookieOf = (res: request.Response): string =>
    setCookie(res).split(';')[0];
  const login = (details: object = {}) =>
    post('login', {
      email: account.email,
      motDePasse: account.motDePasse,
      ...details,
    });
  const askForLink = async (): Promise<string> => {
    await post('forgot-password', { email: account.email }).expect(200);
    return /token=([\w-]+)/.exec(String(warn.mock.lastCall?.[0]))![1];
  };

  it('registers a client, logs them in and never returns the password', async () => {
    const res = await post('register', account).expect(201);
    expect(res.body.user).toMatchObject({
      nom: 'Jean Test',
      email: account.email,
      role: 'client',
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password|scrypt/i);
    expect(setCookie(res)).toMatch(/HttpOnly; SameSite=Lax/);
    await me(cookieOf(res)).expect(200);

    const saved = await db.manager.findOneOrFail(User, {
      where: { email: account.email },
      select: { id: true, passwordHash: true },
    });
    expect(saved.passwordHash).toMatch(/^scrypt\$/);
  });

  it('refuses a role chosen by the visitor', async () => {
    await post('register', { ...account, role: 'admin' }).expect(400);
  });

  it.each([
    { nom: '   ' },
    { email: 'pas-un-email' },
    { telephone: '' },
    { motDePasse: 'court' },
    { nom: 'x'.repeat(121) },
  ])('refuses an invalid registration: %j', async (wrong) => {
    await post('register', { ...account, ...wrong }).expect(400);
  });

  it('refuses an email already used, even in capitals', async () => {
    await post('register', account).expect(201);
    await post('register', {
      ...account,
      email: account.email.toUpperCase(),
    }).expect(409);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    await post('register', account).expect(201);
    const wrong = await login({ motDePasse: 'mauvais-mdp' }).expect(401);
    const unknown = await login({ email: 'inconnu@g-hotel.test' }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('logs in with the email in any letter case', async () => {
    await post('register', account).expect(201);
    await login({ email: account.email.toUpperCase() }).expect(200);
  });

  it('keeps the cookie after the browser closes only with "remember me"', async () => {
    await post('register', account).expect(201);
    expect(setCookie(await login())).not.toMatch(/Expires/);
    const remembered = /Expires=([^;]+)/.exec(
      setCookie(await login({ seSouvenir: true })),
    )![1];
    const days = (Date.parse(remembered) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29);
  });

  it('really ends the session on logout: a copied cookie stops working', async () => {
    const cookie = cookieOf(await post('register', account));
    await post('logout', {}, cookie).expect(200);
    await me(cookie).expect(401);
  });

  it('refuses an expired session, a made-up one and none', async () => {
    const res = await post('register', account);
    await db.manager.update(
      Session,
      { userId: res.body.user.id },
      { expiresAt: new Date(0) },
    );
    await me(cookieOf(res)).expect(401);
    await me('session=nimporte-quoi').expect(401);
    await me('').expect(401);
  });

  it('shuts out a deactivated account at once', async () => {
    const res = await post('register', account);
    await db.manager.update(
      User,
      { id: res.body.user.id },
      { isActive: false },
    );
    await me(cookieOf(res)).expect(401);
    await login().expect(401);
  });

  it('resets the password once, and logs out everywhere', async () => {
    const cookie = cookieOf(await post('register', account));
    const token = await askForLink();
    const reset = { token, nouveauMotDePasse: 'nouveau-mdp-456' };

    const both = await Promise.all([
      post('reset-password', reset),
      post('reset-password', reset),
    ]);
    expect(both.map(({ status }) => status).sort((a, b) => a - b)).toEqual([
      200, 400,
    ]);
    await me(cookie).expect(401);
    await login().expect(401);
    await login({ motDePasse: 'nouveau-mdp-456' }).expect(200);
  });

  it('refuses an expired link, and a link replaced by a newer one', async () => {
    const { body } = await post('register', account);
    const old = await askForLink();
    const recent = await askForLink();
    const nouveauMotDePasse = 'nouveau-mdp-456';
    await post('reset-password', { token: old, nouveauMotDePasse }).expect(400);
    await db.manager.update(
      PasswordToken,
      { userId: body.user.id },
      { expiresAt: new Date(0) },
    );
    await post('reset-password', { token: recent, nouveauMotDePasse }).expect(
      400,
    );
  });

  it('does not reveal whether an email has an account', async () => {
    await post('register', account).expect(201);
    const known = await post('forgot-password', {
      email: account.email,
    }).expect(200);
    const unknown = await post('forgot-password', {
      email: 'inconnu@g-hotel.test',
    }).expect(200);
    expect(known.body).toEqual(unknown.body);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('accepts the seeded accounts', async () => {
    await db.query('TRUNCATE users CASCADE');
    await seed(db, 'mot-de-passe-seed');
    const res = await login({
      email: 'admin@g-hotel.test',
      motDePasse: 'mot-de-passe-seed',
    });
    expect(res.body.user.role).toBe('admin');
  });
});
