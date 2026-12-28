import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import {
  Reservation,
  ReservationNight,
  Room,
  RoomType,
} from '../src/database/entities/index.js';
import { seed } from '../src/database/seed.js';
import { PricingService } from '../src/modules/pricing/pricing.service.js';
import { createTestDatabase } from './test-database.js';

const MISSING_ID = 999_999;

describe('Prices (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let drop: () => Promise<void>;
  let pricing: PricingService;
  let admin: string;
  let receptionist: string;
  let client: string;
  let double: RoomType;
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
    pricing = app.get(PricingService);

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
    double = await db.manager.findOneByOrFail(RoomType, { name: 'Double' });
  });

  afterAll(async () => {
    await app?.close();
    await drop?.();
    if (devDatabase === undefined) delete process.env.DB_NAME;
    else process.env.DB_NAME = devDatabase;
  });

  const patch = (path: string, body: object, cookie = admin) =>
    request(app.getHttpServer())
      .patch(`/api/${path}`)
      .set('Cookie', cookie)
      .send(body);
  const setPrice = (typeId: number, price: unknown, cookie = admin) =>
    patch(
      `room-types/${typeId}/price`,
      { pricePerNightMillimes: price },
      cookie,
    );
  const prices = async () =>
    Object.fromEntries(
      (await db.manager.find(Room, { withDeleted: true })).map((room) => [
        room.number,
        room.pricePerNightMillimes,
      ]),
    );

  it('keeps the price of a type for administrators', async () => {
    await setPrice(double.id, 1000, '').expect(401);
    await setPrice(double.id, 1000, client).expect(403);
    await setPrice(double.id, 1000, receptionist).expect(403);
  });

  it.each([0, -1, 10.5, '100', null, 3_000_000_000, undefined])(
    'refuses the price %j',
    async (price) => {
      const before = await prices();
      await setPrice(double.id, price).expect(400);
      expect(await prices()).toEqual(before);
    },
  );

  it('answers 404 for an unknown type and 400 for an impossible id', async () => {
    await setPrice(MISSING_ID, 1000).expect(404);
    await patch('room-types/abc/price', {
      pricePerNightMillimes: 1000,
    }).expect(400);
  });

  it('changes every room of the type, and no other', async () => {
    const before = await prices();
    const { body } = await setPrice(double.id, 175_250).expect(200);
    expect(body).toEqual({ updatedRooms: 2 });
    expect(await prices()).toEqual({
      ...before,
      '201': 175_250,
      '202': 175_250,
    });
  });

  it('never changes the reservations already made', async () => {
    const saved = async () => ({
      totals: await db.manager.find(Reservation, {
        select: { id: true, totalMillimes: true },
        order: { id: 'ASC' },
      }),
      nights: await db.manager.find(ReservationNight, {
        order: { reservationId: 'ASC', night: 'ASC' },
      }),
    });
    const before = await saved();
    expect(before.nights.length).toBeGreaterThan(0);

    await setPrice(double.id, 1).expect(200);
    const rooms = await db.manager.find(Room);
    for (const { id } of rooms) {
      await patch(`rooms/${id}`, { pricePerNightMillimes: 2 }).expect(200);
    }
    expect(await saved()).toEqual(before);
  });

  it('works out a stay from the current price of the room', async () => {
    const room = await db.manager.findOneByOrFail(Room, { number: '101' });
    await patch(`rooms/${room.id}`, { pricePerNightMillimes: 90_333 });
    const stay = await pricing.quoteStay(room.id, '2030-01-30', '2030-02-02');
    expect(stay.nights.map(({ night }) => night)).toEqual([
      '2030-01-30',
      '2030-01-31',
      '2030-02-01',
    ]);
    expect(stay.totalMillimes).toBe(270_999);
  });

  it('refuses a stay without a night or in an unknown room', async () => {
    await expect(
      pricing.quoteStay(1, '2030-01-02', '2030-01-02'),
    ).rejects.toThrow('Departure must be after arrival.');
    await expect(
      pricing.quoteStay(MISSING_ID, '2030-01-01', '2030-01-02'),
    ).rejects.toThrow('Room not found.');
  });
});
