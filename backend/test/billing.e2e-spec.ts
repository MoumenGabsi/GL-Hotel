import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { Invoice, Payment, Room } from '../src/database/entities/index.js';
import { seed } from '../src/database/seed.js';
import { MailService } from '../src/modules/mail/mail.service.js';
import { createTestDatabase } from './test-database.js';

describe('Invoices and payments (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let drop: () => Promise<void>;
  let client: string;
  let receptionist: string;
  let admin: string;
  let roomId: number;
  let year = 2030;
  const devDatabase = process.env.DB_NAME;

  beforeAll(async () => {
    const database = await createTestDatabase();
    ({ db, drop } = database);
    process.env.DB_NAME = database.name;
    await seed(db, 'mot-de-passe-seed');
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue({ send: () => undefined })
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
    receptionist = await login('reception');
    admin = await login('admin');
    ({ id: roomId } = await db.manager.findOneByOrFail(Room, {
      number: '101',
    }));
  });

  afterAll(async () => {
    await app?.close();
    await drop?.();
    if (devDatabase === undefined) delete process.env.DB_NAME;
    else process.env.DB_NAME = devDatabase;
  });

  interface View {
    number: string;
    status: string;
    totalMillimes: number;
    paidMillimes: number;
    remainingMillimes: number;
    payments: unknown[];
  }
  const http = () => request(app.getHttpServer());
  const url = (id: number, path = '') =>
    `/api/reception/reservations/${id}${path}`;
  const get = (path: string, cookie = receptionist) =>
    http().get(path).set('Cookie', cookie);
  const post = (path: string, body: object = {}, cookie = receptionist) =>
    http().post(path).send(body).set('Cookie', cookie);
  const issue = async (id: number) =>
    (await post(url(id, '/invoice')).expect(201)).body.invoice as View;
  const pay = (id: number, amount: number, remaining: number, others = {}) =>
    post(url(id, '/payments'), {
      method: 'cash',
      amountMillimes: amount,
      expectedRemainingMillimes: remaining,
      ...others,
    });
  /** Two nights booked online in room 101, 180 TND, each time in another year. */
  const book = async () => {
    year += 1;
    const res = await post(
      '/api/reservations',
      {
        roomId,
        checkIn: `${year}-03-01`,
        checkOut: `${year}-03-03`,
        guests: 1,
        expectedTotalMillimes: 180_000,
      },
      client,
    ).expect(201);
    return (res.body.reservation as { id: number }).id;
  };

  it('is for the staff only', async () => {
    const id = await book();
    for (const [cookie, status] of [
      ['', 401],
      [client, 403],
    ] as const) {
      await get('/api/reception/reservations?query=DL', cookie).expect(status);
      await get(url(id), cookie).expect(status);
      await get(url(id, '/invoice'), cookie).expect(status);
      await post(url(id, '/invoice'), {}, cookie).expect(status);
      await post(url(id, '/payments'), {}, cookie).expect(status);
    }
    await get(url(id, '/invoice'), admin).expect(200);
  });

  it('finds a reservation by its number or its customer', async () => {
    const numbers = async (query: string) => {
      const res = await get('/api/reception/reservations')
        .query({ query })
        .expect(200);
      return (res.body.reservations as { number: string }[]).map(
        ({ number }) => number,
      );
    };
    expect(await numbers('test-0002')).toEqual(['TEST-0002']);
    expect(await numbers('passant')).toEqual(['TEST-0002']);
    expect(await numbers('20 000 004')).toEqual(['TEST-0002']);
    expect(await numbers('CLIENT@g-hotel')).toContain('TEST-0001');
    expect(await numbers('%')).toEqual([]);
    await get('/api/reception/reservations').query({ query: ' ' }).expect(400);
    await get(url(999_999)).expect(404);
  });

  it('bills the frozen prices, promotions detailed and tax included', async () => {
    const [{ id }] = (
      await get('/api/reception/reservations').query({ query: 'TEST-0003' })
    ).body.reservations as { id: number }[];
    expect((await get(url(id, '/invoice')).expect(200)).body).toEqual({
      invoice: null,
    });
    // A new price must not change what was agreed.
    await db.query(
      `UPDATE rooms SET price_per_night_millimes = 999000 WHERE number = '202'`,
    );
    const invoice = await issue(id);
    expect(invoice).toMatchObject({
      number: expect.stringMatching(/^INV-2\d{3}-\d{5}$/) as string,
      customer: { name: 'Client Test' },
      usualTotalMillimes: 495_000,
      discountMillimes: 49_500,
      // 445500 / 1.07 = 416355.14
      subtotalMillimes: 416_355,
      taxPercent: 7,
      taxMillimes: 29_145,
      totalMillimes: 445_500,
      paidMillimes: 0,
      remainingMillimes: 445_500,
      status: 'unpaid',
    });
    expect(invoice).toHaveProperty('nights.length', 3);
    expect(invoice).toHaveProperty('nights.0', {
      night: expect.any(String) as string,
      basePriceMillimes: 165_000,
      priceMillimes: 148_500,
      promotion: 'Offre Double -10 %',
    });
  });

  it('goes from unpaid to partial to paid, and never above the total', async () => {
    const id = await book();
    await pay(id, 1, 180_000).expect(404);
    await issue(id);
    await pay(id, 180_001, 180_000).expect(409);
    const partial = await pay(id, 50_500, 180_000).expect(201);
    expect(partial.body.invoice).toMatchObject({
      status: 'partial',
      paidMillimes: 50_500,
      remainingMillimes: 129_500,
      payments: [
        {
          method: 'cash',
          amountMillimes: 50_500,
          receivedBy: expect.any(String) as string,
        },
      ],
    });
    await pay(id, 129_501, 129_500).expect(409);
    const paid = await pay(id, 129_500, 129_500, { method: 'card' }).expect(
      201,
    );
    expect(paid.body.invoice).toMatchObject({
      status: 'paid',
      remainingMillimes: 0,
    });
    await pay(id, 1, 1).expect(409);
  });

  it('refuses invalid payments, and any card data', async () => {
    const id = await book();
    await issue(id);
    for (const body of [
      { amountMillimes: 0 },
      { amountMillimes: -5 },
      { amountMillimes: 10.5 },
      { method: 'cheque' },
      { cardNumber: 'anything' },
    ]) {
      await pay(id, 1000, 180_000, body).expect(400);
    }
    const invoice = await db.manager.findOneByOrFail(Invoice, {
      reservationId: id,
    });
    expect(await db.manager.countBy(Payment, { invoiceId: invoice.id })).toBe(
      0,
    );
  });

  it('takes the same payment sent twice at once only once', async () => {
    const id = await book();
    await issue(id);
    const results = await Promise.all(
      Array.from({ length: 4 }, () => pay(id, 100_000, 180_000)),
    );
    expect(results.map(({ status }) => status).sort()).toEqual([
      201, 409, 409, 409,
    ]);
  });

  it('issues one invoice per reservation, with numbers that follow each other', async () => {
    const id = await book();
    const twice = await Promise.all(
      [1, 2, 3].map(() => post(url(id, '/invoice'))),
    );
    expect(twice.map(({ status }) => status).sort()).toEqual([201, 409, 409]);

    const ids = [await book(), await book(), await book(), await book()];
    const sequence = (await Promise.all(ids.map(issue)))
      .map(({ number }) => Number(number.split('-')[2]))
      .sort((a, b) => a - b);
    expect(sequence).toEqual([0, 1, 2, 3].map((i) => sequence[0] + i));
  });

  it('refuses to bill a cancelled reservation', async () => {
    const id = await book();
    await post(`/api/reservations/${id}/cancel`, {}, client).expect(
      ({ status }) => expect([200, 201]).toContain(status),
    );
    await post(url(id, '/invoice')).expect(409);
    await post(url(999_999, '/invoice')).expect(404);
  });

  it('stops the client from changing or cancelling online once billed', async () => {
    const id = await book();
    const own = async () =>
      (await get(`/api/reservations/${id}`, client).expect(200)).body
        .reservation as { canChange: boolean };
    expect((await own()).canChange).toBe(true);
    await issue(id);
    expect((await own()).canChange).toBe(false);
    await post(`/api/reservations/${id}/cancel`, {}, client).expect(409);
  });
});
