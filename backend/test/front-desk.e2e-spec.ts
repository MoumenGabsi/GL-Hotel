import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import QRCode from 'qrcode';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { hotelToday } from '../src/common/hotel-date.js';
import {
  Reservation,
  ReservationNight,
  ReservationSource,
  ReservationStatus,
  Room,
  RoomStatus,
  User,
} from '../src/database/entities/index.js';
import { ReservationQrTokens1798722000000 } from '../src/database/migrations/1798722000000-ReservationQrTokens.js';
import { seed } from '../src/database/seed.js';
import { type Mail, MailService } from '../src/modules/mail/mail.service.js';
import { createTestDatabase } from './test-database.js';

/** Days from today, at the hotel. */
const day = (offset: number): string => {
  const date = new Date(`${hotelToday()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};

describe('Check-in and check-out (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let drop: () => Promise<void>;
  let client: string;
  let other: string;
  let receptionist: string;
  let admin: string;
  let clientId: number;
  let counter = 0;
  const mails: Mail[] = [];
  const devDatabase = process.env.DB_NAME;

  beforeAll(async () => {
    const database = await createTestDatabase();
    ({ db, drop } = database);
    process.env.DB_NAME = database.name;
    await seed(db, 'mot-de-passe-seed');
    const { id, passwordHash } = await db.manager.findOneOrFail(User, {
      where: { email: 'client@g-hotel.test' },
      select: { id: true, passwordHash: true },
    });
    clientId = id;
    await db.manager.insert(User, {
      name: 'Other',
      email: 'other@g-hotel.test',
      passwordHash,
    });
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue({ send: (mail: Mail) => mails.push(mail) })
      .compile();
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
    other = await login('other');
    receptionist = await login('reception');
    admin = await login('admin');
  });

  afterAll(async () => {
    await app?.close();
    await drop?.();
    if (devDatabase === undefined) delete process.env.DB_NAME;
    else process.env.DB_NAME = devDatabase;
  });

  const http = () => request(app.getHttpServer());
  const get = (path: string, cookie = receptionist) =>
    http().get(path).set('Cookie', cookie);
  const post = (path: string, body: object = {}, cookie = receptionist) =>
    http().post(path).send(body).set('Cookie', cookie);
  const url = (id: number, path: string) =>
    `/api/reception/reservations/${id}/${path}`;

  /** A stay in a room of its own, straight in the database: the past cannot be booked. */
  const stay = async (
    from: number,
    to: number,
    details: Partial<Reservation> = {},
    roomStatus = RoomStatus.Free,
  ) => {
    counter += 1;
    const [{ typeId }] = await db.manager.find(Room, { take: 1 });
    const room = await db.manager.save(Room, {
      number: `F${counter}`,
      typeId,
      capacity: 2,
      pricePerNightMillimes: 100_000,
      status: roomStatus,
    });
    const reservation = await db.manager.save(Reservation, {
      number: `FD-${counter}`,
      roomId: room.id,
      userId: clientId,
      checkIn: day(from),
      checkOut: day(to),
      guests: 1,
      source: ReservationSource.Online,
      totalMillimes: 100_000 * (to - from),
      ...details,
    });
    await db.manager.insert(
      ReservationNight,
      Array.from({ length: to - from }, (_, i) => ({
        reservationId: reservation.id,
        night: day(from + i),
        basePriceMillimes: 100_000,
        priceMillimes: 100_000,
      })),
    );
    return { id: reservation.id, number: reservation.number, roomId: room.id };
  };
  const roomStatus = async (id: number) =>
    (await db.manager.findOneByOrFail(Room, { id })).status;
  const status = async (id: number) =>
    (await db.manager.findOneByOrFail(Reservation, { id })).status;

  it('is for the staff only', async () => {
    const { id } = await stay(0, 1);
    for (const [cookie, code] of [
      ['', 401],
      [client, 403],
    ] as const) {
      await get('/api/reception/today', cookie).expect(code);
      await get('/api/reception/scan/x', cookie).expect(code);
      await post(url(id, 'check-in'), {}, cookie).expect(code);
      await post(url(id, 'check-out'), {}, cookie).expect(code);
    }
    expect(await status(id)).toBe('confirmed');
    await post(url(id, 'check-in'), {}, admin).expect(200);
  });

  it('takes a guest from the arrival to a paid departure', async () => {
    const { id, roomId } = await stay(0, 2);
    const arrived = await post(url(id, 'check-in')).expect(200);
    expect(arrived.body.reservation).toMatchObject({
      status: 'checked_in',
      checkedInAt: expect.any(String) as string,
    });
    expect(await roomStatus(roomId)).toBe('occupied');

    // Unpaid: no invoice, then nothing paid, then a part only.
    await post(url(id, 'check-out')).expect(409);
    await post(url(id, 'invoice')).expect(201);
    await post(url(id, 'check-out')).expect(409);
    const pay = (amountMillimes: number, expectedRemainingMillimes: number) =>
      post(url(id, 'payments'), {
        method: 'cash',
        amountMillimes,
        expectedRemainingMillimes,
      }).expect(201);
    await pay(199_999, 200_000);
    await post(url(id, 'check-out')).expect(409);
    expect(await roomStatus(roomId)).toBe('occupied');
    await pay(1, 1);

    const left = await post(url(id, 'check-out')).expect(200);
    expect(left.body.reservation).toMatchObject({
      status: 'checked_out',
      checkedOutAt: expect.any(String) as string,
    });
    expect(await roomStatus(roomId)).toBe('to_clean');
    await post(url(id, 'check-out')).expect(409);
    await post(url(id, 'check-in')).expect(409);
  });

  it('checks in only once, even with simultaneous requests', async () => {
    const { id } = await stay(0, 1);
    const results = await Promise.all(
      Array.from({ length: 4 }, () => post(url(id, 'check-in'))),
    );
    expect(results.map((res) => res.status).sort()).toEqual([
      200, 409, 409, 409,
    ]);
  });

  it('refuses a cancelled stay, the wrong day and a guest who never came in', async () => {
    const cancelled = await stay(0, 1, {
      status: ReservationStatus.Cancelled,
    });
    const early = await stay(1, 2);
    const over = await stay(-3, -1);
    for (const { id, roomId } of [cancelled, early, over]) {
      const before = await status(id);
      await post(url(id, 'check-in')).expect(409);
      await post(url(id, 'check-out')).expect(409);
      expect(await status(id)).toBe(before);
      expect(await roomStatus(roomId)).toBe('free');
    }
    await post(url(999_999, 'check-in')).expect(404);
  });

  it('accepts a guest who arrives after midnight, on the departure day', async () => {
    const { id } = await stay(-1, 0);
    await post(url(id, 'check-in')).expect(200);
  });

  it('refuses a room that is not ready, and changes nothing', async () => {
    for (const state of [RoomStatus.Occupied, RoomStatus.ToClean]) {
      const { id, roomId } = await stay(0, 1, {}, state);
      await post(url(id, 'check-in')).expect(409);
      expect(await status(id)).toBe('confirmed');
      expect(await roomStatus(roomId)).toBe(state);
    }
  });

  it('lists who arrives and who leaves today', async () => {
    const S = ReservationStatus;
    const stays = {
      arriving: await stay(0, 2),
      arrived: await stay(0, 2, { status: S.CheckedIn }),
      late: await stay(-1, 2),
      leaving: await stay(-2, 0, { status: S.CheckedIn }),
      overdue: await stay(-3, -1, { status: S.CheckedIn }),
      left: await stay(-2, 0, { status: S.CheckedOut }),
    };
    const hidden = [
      await stay(0, 2, { status: S.Cancelled }),
      await stay(1, 2),
      await stay(-3, -1),
      await stay(-3, -1, { status: S.CheckedOut }),
      await stay(-1, 1, { status: S.CheckedIn }),
    ];
    const { body } = await get('/api/reception/today').expect(200);
    const day = body as Record<
      'arrivals' | 'departures',
      { number: string; payment: string | null }[]
    > & { date: string };
    const mine = new Set(
      [...Object.values(stays), ...hidden].map(({ number }) => number),
    );
    const numbers = (list: { number: string }[]) =>
      list
        .map(({ number }) => number)
        .filter((number) => mine.has(number))
        .sort();
    const expected = (...list: { number: string }[]) =>
      list.map(({ number }) => number).sort();
    expect(day.date).toBe(hotelToday());
    expect(numbers(day.arrivals)).toEqual(
      expected(stays.arriving, stays.arrived, stays.late),
    );
    expect(numbers(day.departures)).toEqual(
      expected(stays.leaving, stays.overdue, stays.left),
    );
    expect(
      day.departures.find(({ number }) => number === stays.leaving.number)!
        .payment,
    ).toBeNull();
    expect(JSON.stringify(body)).not.toMatch(/token/i);
  });

  describe('QR code', () => {
    const tokenOf = async (id: number) =>
      (
        await db.manager.findOneOrFail(Reservation, {
          where: { id },
          select: { id: true, qrToken: true },
        })
      ).qrToken;
    const book = async (year: number, path = 'reservations', extra = {}) => {
      const { id: roomId } = await db.manager.findOneByOrFail(Room, {
        number: '101',
      });
      const res = await post(
        `/api/${path}`,
        {
          roomId,
          checkIn: `${year}-03-01`,
          checkOut: `${year}-03-02`,
          guests: 1,
          expectedTotalMillimes: 90_000,
          ...extra,
        },
        path === 'reservations' ? client : receptionist,
      ).expect(201);
      expect(JSON.stringify(res.body)).not.toMatch(/token/i);
      return (res.body.reservation as { id: number }).id;
    };

    it('is unique, holds only a random link, and opens the reservation', async () => {
      mails.splice(0);
      const [first, second] = [await book(2041), await book(2042)];
      const token = await tokenOf(first);
      expect(token).toMatch(/^[\w-]{43}$/);
      expect(token).not.toBe(await tokenOf(second));

      const image = await get(`/api/reservations/${first}/qr-code`, client)
        .expect(200)
        .expect('Content-Type', /image\/png/);
      const expected = await QRCode.toBuffer(
        `${process.env.FRONTEND_URL ?? 'http://localhost:4200'}/reception/scan/${token}`,
        { width: 480 },
      );
      expect(expected.equals(image.body as Buffer)).toBe(true);
      expect(mails[0].attachments![0].content.equals(expected)).toBe(true);

      const scan = await get(`/api/reception/scan/${token}`).expect(200);
      expect(scan.body).toEqual({ reservationId: first });
      await get('/api/reception/scan/not-a-token').expect(404);
    });

    it('is only shown to its client, while the stay is confirmed', async () => {
      const id = await book(2043);
      await get(`/api/reservations/${id}/qr-code`, '').expect(401);
      await get(`/api/reservations/${id}/qr-code`, other).expect(404);
      await post(`/api/reservations/${id}/cancel`, {}, client).expect(200);
      await get(`/api/reservations/${id}/qr-code`, client).expect(404);
    });

    it('is e-mailed for a desk booking on an account, not for a guest', async () => {
      mails.splice(0);
      await book(2044, 'reception/reservations', {
        source: 'phone',
        guestName: 'Walk-in',
        guestPhone: '+216 20 000 009',
      });
      expect(mails).toEqual([]);
      await book(2045, 'reception/reservations', {
        source: 'phone',
        userId: clientId,
      });
      expect(mails).toHaveLength(1);
      expect(mails[0]).toMatchObject({
        to: 'client@g-hotel.test',
        attachments: [{ contentType: 'image/png' }],
      });
    });

    it('is given to the reservations made before, by the migration', async () => {
      const before = await stay(10, 11);
      const cancelled = await stay(10, 11, {
        status: ReservationStatus.Cancelled,
      });
      const kept = await book(2046);
      const token = await tokenOf(kept);
      expect(await tokenOf(before.id)).toBeNull();
      const runner = db.createQueryRunner();
      await new ReservationQrTokens1798722000000().up(runner);
      await runner.release();
      expect(await tokenOf(before.id)).toMatch(/^[0-9a-f]{64}$/);
      expect(await tokenOf(cancelled.id)).toBeNull();
      expect(await tokenOf(kept)).toBe(token);
    });
  });
});
