import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { Amenity, Room } from '../src/database/entities/index.js';
import { seed } from '../src/database/seed.js';
import { createTestDatabase } from './test-database.js';

const MISSING_ID = 999_999;

interface AmenityBody {
  id: number;
  name: string;
  roomCount: number;
}

describe('Amenities (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let drop: () => Promise<void>;
  let admin: string;
  let receptionist: string;
  let client: string;
  let counter = 0;
  const devDatabase = process.env.DB_NAME;

  beforeAll(async () => {
    const database = await createTestDatabase();
    ({ db, drop } = database);
    process.env.DB_NAME = database.name;
    await seed(db, 'mot-de-passe-seed');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();

    const login = async (name: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: `${name}@g-hotel.test`,
          motDePasse: 'mot-de-passe-seed',
        })
        .expect(200);
      return (res.headers['set-cookie'] as unknown as string[])[0].split(
        ';',
      )[0];
    };
    admin = await login('admin');
    receptionist = await login('reception');
    client = await login('client');
  });

  afterAll(async () => {
    await app?.close();
    await drop?.();
    if (devDatabase === undefined) delete process.env.DB_NAME;
    else process.env.DB_NAME = devDatabase;
  });

  type Method = 'get' | 'post' | 'patch' | 'delete';
  const call = (method: Method, path = '', cookie = admin) =>
    request(app.getHttpServer())
      [method](`/api/amenities${path}`)
      .set('Cookie', cookie);
  const create = async (name = `Amenity ${++counter}`) =>
    (await call('post').send({ name }).expect(201)).body.amenity as AmenityBody;
  const list = async () =>
    (await call('get').expect(200)).body.amenities as AmenityBody[];

  it.each<[Method, string]>([
    ['post', ''],
    ['patch', '/1'],
    ['delete', '/1'],
  ])('keeps %s %s for administrators', async (method, path) => {
    await call(method, path, '').send({ name: 'Spa' }).expect(401);
    await call(method, path, client).send({ name: 'Spa' }).expect(403);
    await call(method, path, receptionist).send({ name: 'Spa' }).expect(403);
  });

  it('lets any logged-in user, and nobody else, read the list', async () => {
    await call('get', '', '').expect(401);
    const { body } = await call('get', '', client).expect(200);
    expect(body.amenities).toContainEqual({
      id: expect.any(Number) as number,
      name: 'Vue mer',
      roomCount: 2,
    });
  });

  it('adds, renames and deletes an amenity', async () => {
    const pool = await create('  Swimming   pool ');
    expect(pool).toMatchObject({ name: 'Swimming pool', roomCount: 0 });
    expect(await list()).toContainEqual(pool);

    const { body } = await call('patch', `/${pool.id}`)
      .send({ name: 'Heated pool' })
      .expect(200);
    expect(body.amenity).toEqual({ ...pool, name: 'Heated pool' });

    await call('delete', `/${pool.id}`).expect(204);
    expect(await db.manager.existsBy(Amenity, { id: pool.id })).toBe(false);
  });

  it('refuses a duplicate whatever the letter case and spaces', async () => {
    const hotTub = await create('Hot Tub');
    const other = await create();
    for (const name of ['Hot Tub', 'hot tub', '  HOT   TUB ']) {
      const res = await call('post').send({ name }).expect(409);
      expect(res.body.message).toBe(
        'An amenity with this name already exists.',
      );
      await call('patch', `/${other.id}`).send({ name }).expect(409);
    }
    // Its own name in another letter case is not a duplicate.
    const { body } = await call('patch', `/${hotTub.id}`)
      .send({ name: 'HOT TUB' })
      .expect(200);
    expect(body.amenity.name).toBe('HOT TUB');
  });

  it('creates only one of several simultaneous duplicates', async () => {
    const results = await Promise.all(
      ['Balcony', 'balcony', 'BALCONY'].map((name) =>
        call('post').send({ name }),
      ),
    );
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409, 409,
    ]);
  });

  it.each([
    {},
    { name: '   ' },
    { name: null },
    { name: 12 },
    { name: 'x'.repeat(51) },
    { name: 'Spa', id: 1 },
  ])('refuses an invalid amenity: %j', async (wrong) => {
    const { id } = await create();
    await call('post').send(wrong).expect(400);
    await call('patch', `/${id}`).send(wrong).expect(400);
  });

  it('answers 404 for an unknown amenity and 400 for an impossible id', async () => {
    await call('patch', `/${MISSING_ID}`).send({ name: 'Spa' }).expect(404);
    await call('delete', `/${MISSING_ID}`).expect(404);
    await call('delete', '/abc').expect(400);
  });

  it('takes a deleted amenity off its rooms and keeps the rooms', async () => {
    const { id } = await create();
    const amenities = [{ id }];
    const rooms = await db.manager.find(Room, { take: 2, order: { id: 1 } });
    for (const room of rooms) {
      await db.manager.save(Room, { id: room.id, amenities });
    }
    const count = async () =>
      (await list()).find((amenity) => amenity.id === id)?.roomCount;
    expect(await count()).toBe(2);
    // A deleted room no longer counts.
    await db.manager.softDelete(Room, { id: rooms[0].id });
    expect(await count()).toBe(1);

    await call('delete', `/${id}`).expect(204);
    const kept = await db.manager.findOneOrFail(Room, {
      where: { id: rooms[1].id },
      relations: { amenities: true },
    });
    expect(kept.amenities).toEqual([]);
  });
});
