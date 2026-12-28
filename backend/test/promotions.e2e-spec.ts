import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { hotelToday } from '../src/common/hotel-date.js';
import {
  DiscountType,
  Promotion,
  ReservationNight,
  Room,
  RoomType,
} from '../src/database/entities/index.js';
import { seed } from '../src/database/seed.js';
import { PricingService } from '../src/modules/pricing/pricing.service.js';
import { createTestDatabase } from './test-database.js';

const MISSING_ID = 999_999;

describe('Promotions (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let drop: () => Promise<void>;
  let pricing: PricingService;
  let admin: string;
  let receptionist: string;
  let client: string;
  let double: RoomType;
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

  type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
  const call = (method: Method, path: string, cookie = admin) =>
    request(app.getHttpServer())[method](`/api/${path}`).set('Cookie', cookie);
  /** Far from the seeded promotion. */
  const details = (changes: object = {}) => ({
    name: 'Summer',
    discountType: DiscountType.Percentage,
    discountValue: 20,
    startsOn: '2040-07-01',
    endsOn: '2040-07-10',
    roomIds: [] as number[],
    roomTypeIds: [double.id],
    ...changes,
  });
  const create = async (changes: object = {}) =>
    (await call('post', 'promotions').send(details(changes)).expect(201)).body
      .promotion as { id: number };
  const nightPrices = async (number: string, from: string, to: string) =>
    (await pricing.quoteStay(rooms[number].id, from, to)).nights.map(
      ({ priceMillimes }) => priceMillimes,
    );

  it.each<[Method, string]>([
    ['get', 'promotions'],
    ['get', 'promotions/1'],
    ['post', 'promotions'],
    ['put', 'promotions/1'],
    ['delete', 'promotions/1'],
  ])('keeps %s %s for administrators', async (method, path) => {
    const body = details();
    await call(method, path, '').send(body).expect(401);
    await call(method, path, client).send(body).expect(403);
    await call(method, path, receptionist).send(body).expect(403);
  });

  it('creates, lists, replaces and deletes a promotion', async () => {
    const { id } = await create({ name: '  Summer ' });
    const saved = {
      id,
      name: 'Summer',
      discountType: 'percentage',
      discountValue: 20,
      startsOn: '2040-07-01',
      endsOn: '2040-07-10',
      rooms: [],
      roomTypes: [{ id: double.id, name: 'Double' }],
    };
    const list = await call('get', 'promotions').expect(200);
    expect(list.body.promotions[0]).toEqual(saved);

    const { body } = await call('put', `promotions/${id}`)
      .send(
        details({
          name: 'July',
          discountType: DiscountType.Amount,
          discountValue: 5500,
          roomIds: [rooms['301'].id, rooms['101'].id],
          roomTypeIds: [],
        }),
      )
      .expect(200);
    const replaced = {
      ...saved,
      name: 'July',
      discountType: 'amount',
      discountValue: 5500,
      rooms: [
        { id: rooms['101'].id, number: '101' },
        { id: rooms['301'].id, number: '301' },
      ],
      roomTypes: [],
    };
    expect(body.promotion).toEqual(replaced);
    const one = await call('get', `promotions/${id}`).expect(200);
    expect(one.body.promotion).toEqual(replaced);

    await call('delete', `promotions/${id}`).expect(204);
    await call('get', `promotions/${id}`).expect(404);
    await call('put', `promotions/${id}`).send(details()).expect(404);
    await call('delete', `promotions/${id}`).expect(404);
  });

  it.each([
    { name: ' ' },
    { name: 'x'.repeat(121) },
    { discountType: 'gift' },
    { discountValue: 0 },
    { discountValue: 10.5 },
    { discountValue: 100 },
    { startsOn: '2040-02-30' },
    { startsOn: '2040-7-1' },
    { startsOn: '2040-07-01T10:00:00Z' },
    { startsOn: '0000-01-01' },
    { endsOn: '2040-06-30' },
    { endsOn: null },
    { roomTypeIds: [] },
    { roomTypeIds: [MISSING_ID] },
    { roomIds: [MISSING_ID] },
    { roomIds: [1, 1] },
    { roomIds: undefined },
    { unknown: 1 },
  ])('refuses an invalid promotion: %j', async (wrong) => {
    const count = await db.manager.count(Promotion);
    await call('post', 'promotions').send(details(wrong)).expect(400);
    expect(await db.manager.count(Promotion)).toBe(count);
  });

  it('refuses a discount that leaves nothing to pay in one of its rooms', async () => {
    // 201 costs 150 TND and 202 costs 165 TND.
    const amount = (discountValue: number, changes: object = {}) =>
      details({ discountType: DiscountType.Amount, discountValue, ...changes });
    const { body } = await call('post', 'promotions')
      .send(amount(150_000))
      .expect(400);
    expect(body.message).toContain('room 201');
    await call('post', 'promotions')
      .send(amount(165_000, { roomIds: [rooms['202'].id], roomTypeIds: [] }))
      .expect(400);

    const { id } = await create(amount(149_999));
    await call('put', `promotions/${id}`).send(amount(150_000)).expect(400);
    expect(await nightPrices('201', '2040-07-01', '2040-07-02')).toEqual([1]);

    // A room that becomes cheaper than the discount is sold at its own price.
    await call('patch', `rooms/${rooms['201'].id}`)
      .send({ pricePerNightMillimes: 100_000 })
      .expect(200);
    expect(await nightPrices('201', '2040-07-01', '2040-07-02')).toEqual([
      100_000,
    ]);
    await call('patch', `rooms/${rooms['201'].id}`)
      .send({ pricePerNightMillimes: 150_000 })
      .expect(200);
    await call('delete', `promotions/${id}`).expect(204);
  });

  it('prices a stay night by night, for the rooms and types chosen', async () => {
    const byType = await create();
    const byRoom = await create({
      discountValue: 50,
      startsOn: '2040-07-10',
      endsOn: '2040-07-11',
      roomIds: [rooms['201'].id],
      roomTypeIds: [],
    });
    // 20 % on the last night of the first, 50 % where both apply: no adding up.
    expect(await nightPrices('201', '2040-07-09', '2040-07-13')).toEqual([
      120_000, 75_000, 75_000, 150_000,
    ]);
    expect(await nightPrices('202', '2040-07-09', '2040-07-12')).toEqual([
      132_000, 132_000, 165_000,
    ]);
    expect(await nightPrices('301', '2040-07-09', '2040-07-10')).toEqual([
      320_000,
    ]);
    for (const { id } of [byType, byRoom]) {
      await call('delete', `promotions/${id}`).expect(204);
    }
  });

  it("shows clients tonight's offer with the usual price", async () => {
    const today = hotelToday();
    const offers = async () => {
      const { body } = await call('get', 'rooms', client).expect(200);
      return Object.fromEntries(
        (
          body.rooms as {
            number: string;
            pricePerNightMillimes: number;
            currentOffer: object | null;
          }[]
        ).map((room) => [
          room.number,
          [room.pricePerNightMillimes, room.currentOffer],
        ]),
      );
    };
    const { id } = await create({
      name: 'Today only',
      startsOn: today,
      endsOn: today,
      roomIds: [rooms['301'].id],
      roomTypeIds: [],
    });
    const offer = {
      name: 'Today only',
      endsOn: today,
      priceMillimes: 256_000,
    };
    expect(await offers()).toMatchObject({
      '101': [90_000, null],
      '301': [320_000, offer],
    });
    const one = await call('get', `rooms/${rooms['301'].id}`, client);
    expect(one.body.room.currentOffer).toEqual(offer);
    await call('delete', `promotions/${id}`).expect(204);
    expect((await offers())['301']).toEqual([320_000, null]);
  });

  it('keeps the price of booked nights when their promotion is deleted', async () => {
    const booked = () =>
      db.manager.find(ReservationNight, {
        order: { reservationId: 'ASC', night: 'ASC' },
      });
    const before = await booked();
    const { promotionId } = before.find((night) => night.promotionId)!;
    await call('delete', `promotions/${promotionId}`).expect(204);
    const after = await booked();
    const prices = (nights: ReservationNight[]) =>
      nights.map((n) => [n.basePriceMillimes, n.priceMillimes]);
    expect(prices(after)).toEqual(prices(before));
    expect(after.some((night) => night.promotionId)).toBe(false);
  });
});
