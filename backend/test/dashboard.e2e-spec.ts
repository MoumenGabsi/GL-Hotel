import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { hotelToday, nightsBetween } from '../src/common/hotel-date.js';
import {
  Invoice,
  Payment,
  PaymentMethod,
  Reservation,
  ReservationNight,
  ReservationSource,
  ReservationStatus as Status,
  Room,
  RoomType,
} from '../src/database/entities/index.js';
import { seed } from '../src/database/seed.js';
import { createTestDatabase } from './test-database.js';

describe('Dashboard (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let drop: () => Promise<void>;
  let client: string;
  let receptionist: string;
  let admin: string;
  let rooms: Room[];
  let counter = 0;
  const devDatabase = process.env.DB_NAME;

  beforeAll(async () => {
    const database = await createTestDatabase();
    ({ db, drop } = database);
    process.env.DB_NAME = database.name;
    await seed(db, 'mot-de-passe-seed');
    // Only the accounts are kept: every figure below comes from this file.
    await db.query('TRUNCATE rooms, reservations RESTART IDENTITY CASCADE');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    const login = async (name: string) => {
      const res = await http()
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
    client = await login('client');
    receptionist = await login('reception');
    admin = await login('admin');

    const [type] = await db.manager.find(RoomType, { take: 1 });
    // Four rooms: the third arrives on 6 March 2020, the fourth is deleted on the 3rd.
    rooms = await db.manager.save(
      Room,
      ['1', '2', '3', '4'].map((number) => ({
        number,
        typeId: type.id,
        capacity: 2,
        pricePerNightMillimes: 100_000,
        createdAt: new Date(
          number === '3' ? '2020-03-06T12:00:00Z' : '2020-01-01T12:00:00Z',
        ),
        deletedAt: number === '4' ? new Date('2020-03-03T12:00:00Z') : null,
      })),
    );
  });

  afterAll(async () => {
    await app?.close();
    await drop?.();
    if (devDatabase === undefined) delete process.env.DB_NAME;
    else process.env.DB_NAME = devDatabase;
  });

  const http = () => request(app.getHttpServer());
  const get = (query: object, cookie = admin) =>
    http().get('/api/dashboard').query(query).set('Cookie', cookie);
  const figures = async (from: string, to: string) =>
    (await get({ from, to }).expect(200)).body as Record<string, unknown>;
  const stay = async (
    room: number,
    checkIn: string,
    checkOut: string,
    status: Status,
    details: Partial<Reservation> = {},
  ) => {
    counter += 1;
    const nights = nightsBetween(checkIn, checkOut);
    const { id } = await db.manager.save(Reservation, {
      number: `DB-${counter}`,
      roomId: rooms[room - 1].id,
      guestName: 'Guest',
      guestPhone: '20 000 000',
      checkIn,
      checkOut,
      guests: 1,
      source: ReservationSource.OnSite,
      status,
      totalMillimes: 100_000 * nights.length,
      ...details,
    });
    await db.manager.insert(
      ReservationNight,
      nights.map((night) => ({
        reservationId: id,
        night,
        basePriceMillimes: 100_000,
        priceMillimes: 100_000,
      })),
    );
    return id;
  };

  it('is for administrators only', async () => {
    const period = { from: '2020-03-01', to: '2020-03-10' };
    await get(period, '').expect(401);
    await get(period, client).expect(403);
    await get(period, receptionist).expect(403);
  });

  it('refuses a missing, impossible, reversed or endless period', async () => {
    for (const period of [
      {},
      { from: '2020-03-01' },
      { from: '2020-02-30', to: '2020-03-01' },
      { from: '2020-03-02', to: '2020-03-01' },
      { from: '2020-01-01', to: '2021-01-01' },
    ]) {
      await get(period).expect(400);
    }
    await get({ from: '2020-01-01', to: '2020-12-31' }).expect(200);
  });

  it('works out every figure from known data', async () => {
    // 3 nights, 2 of them in the period: from 1 to 10 March.
    const first = await stay(1, '2020-02-29', '2020-03-03', Status.CheckedOut, {
      // 23:30 on 29 February in UTC is already 1 March in Tunis.
      checkedInAt: new Date('2020-02-29T23:30:00Z'),
      checkedOutAt: new Date('2020-03-03T09:00:00Z'),
    });
    // 4 nights, 2 of them in the period.
    await stay(2, '2020-03-09', '2020-03-13', Status.CheckedOut, {
      checkedInAt: new Date('2020-03-09T14:00:00Z'),
      // 23:30 on 10 March in UTC is 11 March in Tunis: after the period.
      checkedOutAt: new Date('2020-03-10T23:30:00Z'),
    });
    // Neither a cancelled stay nor a guest who never came occupies a room.
    await stay(1, '2020-03-05', '2020-03-08', Status.Cancelled, {
      cancelledAt: new Date('2020-03-04T10:00:00Z'),
    });
    await stay(1, '2020-03-05', '2020-03-07', Status.Confirmed);

    const invoice = await db.manager.save(Invoice, {
      number: 'INV-TEST',
      reservationId: first,
      subtotalMillimes: 300_000,
      taxMillimes: 0,
      totalMillimes: 300_000,
    });
    await db.manager.insert(
      Payment,
      (
        [
          [50_500, '2020-02-29T22:59:00Z'], // 29 February in Tunis
          [100_250, '2020-02-29T23:00:00Z'], // midnight, 1 March
          [99_250, '2020-03-10T22:59:00Z'], // 10 March, 23:59
          [50_000, '2020-03-10T23:00:00Z'], // 11 March
        ] as const
      ).map(([amountMillimes, paidAt]) => ({
        invoiceId: invoice.id,
        method: PaymentMethod.Cash,
        amountMillimes,
        paidAt: new Date(paidAt),
      })),
    );

    expect(await figures('2020-03-01', '2020-03-10')).toMatchObject({
      // Rooms 1 and 2: 10 nights each. Room 3: from the 6th, 5. Room 4: the 1st and 2nd, 2.
      occupancy: { occupiedNights: 4, availableNights: 27, percent: 14.8 },
      revenueMillimes: 199_500,
      arrivals: 2,
      departures: 1,
      cancellations: 1,
    });
  });

  it('gives zeros for a quiet period, and no rate without any room', async () => {
    expect(await figures('2019-01-01', '2019-01-31')).toMatchObject({
      occupancy: { occupiedNights: 0, availableNights: 0, percent: null },
      revenueMillimes: 0,
      arrivals: 0,
      departures: 0,
      cancellations: 0,
    });
  });

  it('counts tonight the guests here and those still expected', async () => {
    const day = (offset: number) => {
      const date = new Date(`${hotelToday()}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + offset);
      return date.toISOString().slice(0, 10);
    };
    await stay(1, day(-1), day(1), Status.CheckedIn);
    // Leaves today: not here tonight.
    await stay(2, day(-2), day(0), Status.CheckedIn);
    const today = async () =>
      (await figures('2020-03-01', '2020-03-01')).today as object;
    expect(await today()).toEqual({
      occupiedNights: 1,
      availableNights: 3,
      percent: 33.3,
    });
    await stay(2, day(0), day(1), Status.Confirmed);
    expect(await today()).toMatchObject({ occupiedNights: 2, percent: 66.7 });
  });
});
