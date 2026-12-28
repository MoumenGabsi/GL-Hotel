import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { User } from '../src/database/entities/index.js';
import { createTestDatabase } from './test-database.js';

describe('Profile (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let drop: () => Promise<void>;
  let counter = 0;
  const devDatabase = process.env.DB_NAME;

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

  const account = () => {
    counter += 1;
    return {
      nom: 'Jean Test',
      email: `jean${counter}@g-hotel.test`,
      telephone: '+216 20 000 000',
      motDePasse: 'motdepasse123',
    };
  };
  const register = (details: Record<string, unknown> = {}) =>
    request(app.getHttpServer()).post('/api/auth/register').send(details);
  const cookieOf = (res: request.Response): string =>
    (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
  const update = (cookie: string, body: object = {}) =>
    request(app.getHttpServer())
      .put('/api/profile')
      .set('Cookie', cookie)
      .send(body);
  const changePassword = (cookie: string, body: object = {}) =>
    request(app.getHttpServer())
      .post('/api/profile/password')
      .set('Cookie', cookie)
      .send(body);

  it('updates the name, phone and email of the session user only', async () => {
    const details = account();
    const cookie = cookieOf(await register(details));
    const next = {
      nom: 'Jean Modifié',
      email: 'jean.modifie@g-hotel.test',
      telephone: '+216 99 111 222',
    };

    const res = await update(cookie, next).expect(200);
    expect(res.body.message).toBe('Your profile has been updated.');
    expect(res.body.user).toMatchObject({ ...next, role: 'client' });
    expect(JSON.stringify(res.body)).not.toMatch(/password|scrypt/i);

    const me = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', cookie)
      .expect(200);
    expect(me.body.user).toMatchObject(next);

    const saved = await db.manager.findOneByOrFail(User, {
      id: res.body.user.id,
    });
    expect(saved).toMatchObject({
      name: next.nom,
      email: next.email,
      phone: next.telephone,
    });
  });

  it('refuses an email already used, even in capitals, and keeps the old values', async () => {
    const firstDetails = account();
    const first = cookieOf(await register(firstDetails));
    const secondDetails = account();
    await register(secondDetails);

    await update(first, {
      nom: 'Autre',
      email: secondDetails.email.toUpperCase(),
      telephone: '11111111',
    }).expect(409);

    const unchanged = await db.manager.findOneByOrFail(User, {
      email: firstDetails.email,
    });
    expect(unchanged).toMatchObject({
      name: 'Jean Test',
      phone: firstDetails.telephone,
    });
  });

  it('allows saving with the current email and rejects invalid fields', async () => {
    const details = account();
    const cookie = cookieOf(await register(details));
    await update(cookie, {
      nom: 'Nouveau Nom',
      email: details.email,
      telephone: details.telephone,
    }).expect(200);
    for (const wrong of [
      { nom: '  ' },
      { email: 'pas-un-email' },
      { telephone: '' },
    ]) {
      await update(cookie, { ...details, ...wrong }).expect(400);
    }
  });

  it('never takes the user id from the request: unknown fields are refused and another account is untouched', async () => {
    const mine = await register(account());
    const other = await register(account());
    const cookie = cookieOf(mine);

    await update(cookie, {
      nom: 'Jean',
      email: 'jean@g-hotel.test',
      telephone: '12345678',
      id: other.body.user.id,
    }).expect(400);
    await update(cookie, {
      nom: 'Jean',
      email: 'jean@g-hotel.test',
      telephone: '12345678',
      userId: other.body.user.id,
    }).expect(400);
    await changePassword(cookie, {
      ancienMotDePasse: 'motdepasse123',
      nouveauMotDePasse: 'nouveau-mdp-456',
      id: other.body.user.id,
    }).expect(400);

    expect(
      await db.manager.findOneByOrFail(User, { id: other.body.user.id }),
    ).toMatchObject({
      name: 'Jean Test',
      email: other.body.user.email,
    });
  });

  it('refuses every route without a valid session', async () => {
    const body = {
      nom: 'Jean',
      email: 'jean@g-hotel.test',
      telephone: '12345678',
    };
    await update('', body).expect(401);
    await update('session=nimporte-quoi', body).expect(401);
    await changePassword('', {
      ancienMotDePasse: 'motdepasse123',
      nouveauMotDePasse: 'nouveau-mdp-456',
    }).expect(401);
  });

  it('requires the current password and does not change it when wrong', async () => {
    const details = account();
    const cookie = cookieOf(await register(details));

    const wrong = await changePassword(cookie, {
      ancienMotDePasse: 'mauvais-mdp',
      nouveauMotDePasse: 'nouveau-mdp-456',
    }).expect(400);
    expect(wrong.body.message).toBe('Incorrect current password.');

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: details.email, motDePasse: details.motDePasse })
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', cookie)
      .expect(200);
  });

  it('changes the password, keeps the current session and revokes the other ones', async () => {
    const details = account();
    const firstCookie = cookieOf(await register(details));
    const secondCookie = cookieOf(
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: details.email, motDePasse: details.motDePasse }),
    );

    const res = await changePassword(firstCookie, {
      ancienMotDePasse: details.motDePasse,
      nouveauMotDePasse: 'nouveau-mdp-456',
    }).expect(200);
    expect(res.body.message).toBe('Your password has been changed.');

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', firstCookie)
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', secondCookie)
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: details.email, motDePasse: details.motDePasse })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: details.email, motDePasse: 'nouveau-mdp-456' })
      .expect(200);

    const saved = await db.manager.findOneOrFail(User, {
      where: { email: details.email },
      select: { id: true, passwordHash: true },
    });
    expect(saved.passwordHash).toMatch(/^scrypt\$/);
  });
});
