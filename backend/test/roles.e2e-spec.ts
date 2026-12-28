import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { RoomType, User, UserRole } from '../src/database/entities/index.js';
import { seed } from '../src/database/seed.js';
import { createTestDatabase } from './test-database.js';

describe('Roles (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let drop: () => Promise<void>;
  const devDatabase = process.env.DB_NAME;
  const seedPassword = 'mot-de-passe-seed';
  let cookies: Record<UserRole, string>;
  let ids: Record<UserRole, number>;
  let typeId: number;
  let counter = 0;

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
      const email = `${name}@g-hotel.test`;
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, motDePasse: seedPassword })
        .expect(200);
      cookies[res.body.user.role as UserRole] = (
        res.headers['set-cookie'] as unknown as string[]
      )[0].split(';')[0];
      ids[res.body.user.role as UserRole] = res.body.user.id;
    }
    typeId = (await db.manager.findOneByOrFail(RoomType, { name: 'Double' }))
      .id;
  });

  afterAll(async () => {
    await app?.close();
    await drop?.();
    if (devDatabase === undefined) delete process.env.DB_NAME;
    else process.env.DB_NAME = devDatabase;
  });

  const call = (
    method: 'get' | 'post' | 'patch' | 'put',
    path: string,
    cookie = cookies.admin,
  ) =>
    request(app.getHttpServer())[method](`/api/${path}`).set('Cookie', cookie);
  const roomDetails = () => ({
    number: `N${++counter}`,
    typeId,
    capacity: 2,
    pricePerNightMillimes: 150_000,
  });
  const setRole = (id: number, role: string, cookie = cookies.admin) =>
    call('patch', `users/${id}/role`, cookie).send({ role });

  it('seeds the first administrator with a hashed password, never in the code', async () => {
    const admin = await db.manager.findOneOrFail(User, {
      where: { role: UserRole.Admin },
      select: { id: true, email: true, passwordHash: true },
    });
    expect(admin.email).toBe('admin@g-hotel.test');
    expect(admin.passwordHash).toMatch(/^scrypt\$/);
    expect(admin.passwordHash).not.toContain(seedPassword);
    expect(await db.manager.countBy(User, { role: UserRole.Admin })).toBe(1);
    expect(
      await db.manager.countBy(User, { role: UserRole.Receptionist }),
    ).toBe(1);
    expect(await db.manager.countBy(User, { role: UserRole.Client })).toBe(1);
  });

  it('gives every new account the client role and rejects a role in registration', async () => {
    const details = {
      nom: 'Nouveau Client',
      email: `nouveau${++counter}@g-hotel.test`,
      telephone: '20000000',
      motDePasse: 'motdepasse123',
    };
    const res = await call('post', 'auth/register', '')
      .send(details)
      .expect(201);
    expect(res.body.user.role).toBe('client');
    await call('post', 'auth/register', '')
      .send({
        ...details,
        email: `autre${counter}@g-hotel.test`,
        role: 'admin',
      })
      .expect(400);
  });

  it('refuses role management without a session', async () => {
    await call('get', 'users', '').expect(401);
    await setRole(ids.client, 'admin', '').expect(401);
  });

  it.each([
    ['client', 403],
    ['receptionist', 403],
    ['admin', 200],
  ] as const)(
    'gives %s the listed access to GET /api/users',
    async (role, status) => {
      const res = await call('get', 'users', cookies[role]).expect(status);
      if (status === 200) {
        expect(res.body.users.map((u: { email: string }) => u.email)).toEqual(
          expect.arrayContaining([
            'admin@g-hotel.test',
            'reception@g-hotel.test',
            'client@g-hotel.test',
          ]),
        );
        expect(JSON.stringify(res.body)).not.toMatch(/password|scrypt/i);
      }
    },
  );

  it.each([
    ['client', 403],
    ['receptionist', 403],
    ['admin', 200],
  ] as const)(
    'gives %s the listed access to PATCH /api/users/:id/role',
    async (role, status) => {
      const res = await setRole(
        ids.client,
        'receptionist',
        cookies[role],
      ).expect(status);
      if (status === 200) {
        expect(res.body.user).toMatchObject({
          id: ids.client,
          role: 'receptionist',
        });
        expect(res.body.message).toBe('Role updated.');
        expect(JSON.stringify(res.body)).not.toMatch(/password|scrypt/i);
        // Put the seed role back for the other tests.
        await setRole(ids.client, 'client').expect(200);
      }
    },
  );

  it('keeps room writes for administrators and reads for every logged-in role', async () => {
    for (const role of ['client', 'receptionist'] as const) {
      await call('post', 'rooms', cookies[role])
        .send(roomDetails())
        .expect(403);
      await call('get', 'rooms', cookies[role]).expect(200);
      await call('put', 'profile', cookies[role])
        .send({
          nom: 'Nom',
          email: `${role}@g-hotel.test`,
          telephone: '12345678',
        })
        .expect(200);
    }
    await call('post', 'rooms', cookies.admin).send(roomDetails()).expect(201);
  });

  it('applies a role change immediately to the existing session, without a new login', async () => {
    const extra = await call('post', 'auth/register', '')
      .send({
        nom: 'Promu',
        email: `promu${++counter}@g-hotel.test`,
        telephone: '11111111',
        motDePasse: 'motdepasse123',
      })
      .expect(201);
    const id = extra.body.user.id as number;
    const cookie = (
      extra.headers['set-cookie'] as unknown as string[]
    )[0].split(';')[0];

    await call('post', 'rooms', cookie).send(roomDetails()).expect(403);
    await setRole(id, 'receptionist').expect(200);
    await call('get', 'auth/me', cookie).expect(200);
    await call('post', 'rooms', cookie).send(roomDetails()).expect(403);
    await call('get', 'users', cookie).expect(403);

    await setRole(id, 'admin').expect(200);
    await call('post', 'rooms', cookie).send(roomDetails()).expect(201);
    await call('get', 'users', cookie).expect(200);

    await setRole(id, 'client').expect(200);
    await call('get', 'auth/me', cookie).expect(200);
    await call('get', 'users', cookie).expect(403);
    await call('post', 'rooms', cookie).send(roomDetails()).expect(403);
  });

  it('refuses invalid roles, unknown ids, extra fields and self-demotion', async () => {
    await setRole(ids.client, 'superadmin').expect(400);
    await setRole(ids.client, '').expect(400);
    await call('patch', `users/${ids.client}/role`)
      .send({ role: 'admin', isActive: false })
      .expect(400);
    await setRole(999_999, 'admin').expect(404);
    await call('patch', 'users/abc/role').send({ role: 'admin' }).expect(400);
    await setRole(ids.admin, 'client').expect(400);
    expect((await call('get', 'auth/me')).body.user.role).toBe('admin');
  });
});
