import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { Room, RoomStatus } from '../src/database/entities/index.js';
import { seed } from '../src/database/seed.js';
import { RoomStatusService } from '../src/modules/rooms/room-status.service.js';
import { createTestDatabase } from './test-database.js';

const MISSING_ID = 999_999;

describe('Room statuses (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let drop: () => Promise<void>;
  let statuses: RoomStatusService;
  let admin: string;
  let receptionist: string;
  let client: string;
  let rooms: Record<string, Room>;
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
    statuses = app.get(RoomStatusService);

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
    rooms = Object.fromEntries(
      (await db.manager.find(Room)).map((room) => [room.number, room]),
    );
  });

  afterAll(async () => {
    await app?.close();
    await drop?.();
    if (devDatabase === undefined) delete process.env.DB_NAME;
    else process.env.DB_NAME = devDatabase;
  });

  const list = (cookie = receptionist) =>
    request(app.getHttpServer())
      .get('/api/room-statuses')
      .set('Cookie', cookie);
  const mark =
    (state: 'clean' | 'to-clean') =>
    (id: number | string, cookie = receptionist) =>
      request(app.getHttpServer())
        .post(`/api/room-statuses/${id}/${state}`)
        .set('Cookie', cookie);
  const clean = mark('clean');
  const toClean = mark('to-clean');
  /** Puts room 101 in a state directly, whatever the rules. */
  const given = (status: RoomStatus) =>
    db.manager.update(Room, { id: rooms['101'].id }, { status });
  const current = async () =>
    (await db.manager.findOneByOrFail(Room, { id: rooms['101'].id })).status;

  it('is for the staff only', async () => {
    const { id } = rooms['102'];
    await list('').expect(401);
    await clean(id, '').expect(401);
    await list(client).expect(403);
    await clean(id, client).expect(403);
    await toClean(id, '').expect(401);
    await toClean(id, client).expect(403);
    await list(receptionist).expect(200);
    await list(admin).expect(200);
  });

  it('never tells clients the status of a room', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/api/rooms')
      .set('Cookie', client)
      .expect(200);
    expect(body.rooms[0]).not.toHaveProperty('status');
  });

  it('lists every room with its status, by number', async () => {
    const { body } = await list().expect(200);
    const found = body.rooms as { number: string; status: string }[];
    expect(found.map((room) => [room.number, room.status])).toEqual([
      ['101', 'free'],
      ['102', 'to_clean'],
      ['201', 'occupied'],
      ['202', 'free'],
      ['301', 'free'],
    ]);
    expect(found[0]).toEqual({
      id: rooms['101'].id,
      number: '101',
      type: { id: rooms['101'].typeId, name: 'Simple' },
      status: 'free',
    });
  });

  it.each(['receptionist', 'admin'])(
    'lets a %s free a cleaned room',
    async (role) => {
      await given(RoomStatus.ToClean);
      const { id } = rooms['101'];
      const { body } = await clean(
        id,
        role === 'admin' ? admin : receptionist,
      ).expect(200);
      expect(body.room).toMatchObject({ id, number: '101', status: 'free' });
      expect(await current()).toBe(RoomStatus.Free);
    },
  );

  it.each([RoomStatus.Free, RoomStatus.Occupied])(
    'refuses to clean a room that is %s',
    async (status) => {
      await given(status);
      const { body } = await clean(rooms['101'].id).expect(409);
      expect(body.message).toContain('Room 101 is');
      expect(await current()).toBe(status);
    },
  );

  it.each(['receptionist', 'admin'])(
    'lets a %s send a free room back to cleaning',
    async (role) => {
      await given(RoomStatus.Free);
      const { id } = rooms['101'];
      const { body } = await toClean(
        id,
        role === 'admin' ? admin : receptionist,
      ).expect(200);
      expect(body.room).toMatchObject({
        id,
        number: '101',
        status: 'to_clean',
      });
      expect(await current()).toBe(RoomStatus.ToClean);
    },
  );

  it.each([RoomStatus.Occupied, RoomStatus.ToClean])(
    'refuses to send back to cleaning a room that is %s',
    async (status) => {
      await given(status);
      await toClean(rooms['101'].id).expect(409);
      expect(await current()).toBe(status);
    },
  );

  it('never lets a check-in and a return to cleaning both succeed', async () => {
    await given(RoomStatus.Free);
    const { id } = rooms['101'];
    const [checkIn, back] = await Promise.all([
      statuses.occupy(db.manager, id).then(
        () => true,
        () => false,
      ),
      toClean(id).then(({ status }) => status === 200),
    ]);
    expect(checkIn).not.toBe(back);
    expect(await current()).toBe(
      checkIn ? RoomStatus.Occupied : RoomStatus.ToClean,
    );
  });

  const changes = {
    occupy: [RoomStatus.Free, RoomStatus.Occupied],
    vacate: [RoomStatus.Occupied, RoomStatus.ToClean],
  } as const;
  describe.each(['occupy', 'vacate'] as const)('%s', (change) => {
    const [from, to] = changes[change];

    it.each(Object.values(RoomStatus))('from %s', async (status) => {
      await given(status);
      const attempt = statuses[change](db.manager, rooms['101'].id);
      if (status === from) {
        await attempt;
        expect(await current()).toBe(to);
      } else {
        await expect(attempt).rejects.toThrow(
          status === to ? 'is already' : 'it cannot become',
        );
        expect(await current()).toBe(status);
      }
    });
  });

  it('undoes the change when the check-in around it fails', async () => {
    await given(RoomStatus.Free);
    await expect(
      db.transaction(async (transaction) => {
        await statuses.occupy(transaction, rooms['101'].id);
        throw new Error('Reservation refused');
      }),
    ).rejects.toThrow('Reservation refused');
    expect(await current()).toBe(RoomStatus.Free);
  });

  it('accepts only one of several simultaneous changes', async () => {
    await given(RoomStatus.Free);
    const checkIns = await Promise.allSettled(
      [1, 2, 3].map(() =>
        db.transaction((transaction) =>
          statuses.occupy(transaction, rooms['101'].id),
        ),
      ),
    );
    expect(checkIns.filter((r) => r.status === 'fulfilled')).toHaveLength(1);

    await given(RoomStatus.ToClean);
    const cleanings = await Promise.all(
      [1, 2, 3].map(() => clean(rooms['101'].id)),
    );
    expect(cleanings.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 409, 409,
    ]);
  });

  it('does not find an unknown or deleted room', async () => {
    await clean(MISSING_ID).expect(404);
    await clean('abc').expect(400);
    await toClean(MISSING_ID).expect(404);
    await db.manager.update(
      Room,
      { id: rooms['301'].id },
      { status: RoomStatus.ToClean },
    );
    await db.manager.softDelete(Room, { id: rooms['301'].id });
    await clean(rooms['301'].id).expect(404);
    const { body } = await list().expect(200);
    expect(body.rooms).toHaveLength(4);
  });
});
