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
  Reservation,
  ReservationNight,
  ReservationSource,
  ReservationStatus,
  Room,
  User,
} from '../src/database/entities/index.js';
import { seed } from '../src/database/seed.js';
import { type Mail, MailService } from '../src/modules/mail/mail.service.js';
import { ReservationsService } from '../src/modules/reservations/reservations.service.js';
import { createTestDatabase } from './test-database.js';

describe('Reservations (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let drop: () => Promise<void>;
  let client: string;
  let other: string;
  let receptionist: string;
  let admin: string;
  let rooms: Record<string, Room>;
  const mails: Mail[] = [];
  const devDatabase = process.env.DB_NAME;

  beforeAll(async () => {
    const database = await createTestDatabase();
    ({ db, drop } = database);
    process.env.DB_NAME = database.name;
    await seed(db, 'mot-de-passe-seed');
    const { passwordHash } = await db.manager.findOneOrFail(User, {
      where: { email: 'client@g-hotel.test' },
      select: { id: true, passwordHash: true },
    });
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
    client = await login('client');
    other = await login('other');
    receptionist = await login('reception');
    admin = await login('admin');
    rooms = Object.fromEntries(
      (await db.manager.find(Room)).map((room) => [room.number, room]),
    );
  });

  beforeEach(() => mails.splice(0));

  afterAll(async () => {
    await app?.close();
    await drop?.();
    if (devDatabase === undefined) delete process.env.DB_NAME;
    else process.env.DB_NAME = devDatabase;
  });

  interface View {
    id: number;
    number: string;
    status: string;
    totalMillimes: number;
    usualTotalMillimes: number;
    nights: { night: string; priceMillimes: number }[];
  }
  const http = () => request(app.getHttpServer());
  /** Two nights in room 101, at 90 TND, unless told otherwise. */
  const stay = (checkIn: string, checkOut: string, others: object = {}) => ({
    roomId: rooms['101'].id,
    checkIn,
    checkOut,
    guests: 1,
    ...others,
  });
  const quote = (query: object, cookie = client) =>
    http().get('/api/reservations/quote').query(query).set('Cookie', cookie);
  const post = (body: object, cookie = client) =>
    http().post('/api/reservations').send(body).set('Cookie', cookie);
  const book = async (body: object, cookie = client) =>
    (await post(body, cookie).expect(201)).body.reservation as View;

  it('is for clients only', async () => {
    const body = stay('2040-01-01', '2040-01-03');
    for (const [cookie, status] of [
      ['', 401],
      [receptionist, 403],
      [admin, 403],
    ] as const) {
      await quote(body, cookie).expect(status);
      await post({ ...body, expectedTotalMillimes: 180_000 }, cookie).expect(
        status,
      );
      await http()
        .get('/api/reservations/1')
        .set('Cookie', cookie)
        .expect(status);
    }
  });

  it('prices each night with promotions, then freezes what was shown', async () => {
    const promotion = await db.manager.save(Promotion, {
      name: 'One night',
      discountType: DiscountType.Percentage,
      discountValue: 50,
      startsOn: '2040-01-02',
      endsOn: '2040-01-02',
      rooms: [{ id: rooms['101'].id }],
      roomTypes: [],
    });
    const body = stay('2040-01-01', '2040-01-04');
    const shown = (await quote(body).expect(200)).body.quote as View;
    expect(shown).toMatchObject({
      room: { id: rooms['101'].id, number: '101', type: { name: 'Simple' } },
      totalMillimes: 225_000,
      usualTotalMillimes: 270_000,
    });
    expect(shown.nights.map(({ priceMillimes }) => priceMillimes)).toEqual([
      90_000, 45_000, 90_000,
    ]);

    const booked = await book({ ...body, expectedTotalMillimes: 225_000 });
    expect(booked).toMatchObject({
      status: 'confirmed',
      checkIn: '2040-01-01',
      checkOut: '2040-01-04',
      guests: 1,
      nights: shown.nights,
      totalMillimes: 225_000,
      usualTotalMillimes: 270_000,
    });
    expect(booked.number).toMatch(/^DL-/);
    const saved = await db.manager.findOneByOrFail(Reservation, {
      id: booked.id,
    });
    const { id: userId } = await db.manager.findOneByOrFail(User, {
      email: 'client@g-hotel.test',
    });
    expect(saved).toMatchObject({
      userId,
      source: ReservationSource.Online,
      createdById: null,
    });
    const nights = await db.manager.find(ReservationNight, {
      where: { reservationId: booked.id },
      order: { night: 'ASC' },
    });
    expect(nights.map(({ promotionId }) => promotionId)).toEqual([
      null,
      promotion.id,
      null,
    ]);

    // Neither the end of the promotion nor a new price changes it.
    await db.manager.delete(Promotion, { id: promotion.id });
    await db.manager.update(
      Room,
      { id: rooms['101'].id },
      { pricePerNightMillimes: 100_000 },
    );
    const res = await http()
      .get(`/api/reservations/${booked.id}`)
      .set('Cookie', client)
      .expect(200);
    expect(res.body.reservation).toEqual(booked);
    await db.manager.update(
      Room,
      { id: rooms['101'].id },
      { pricePerNightMillimes: 90_000 },
    );
  });

  it('sends the confirmation to the client', async () => {
    const { number } = await book({
      ...stay('2040-02-01', '2040-02-03'),
      expectedTotalMillimes: 180_000,
    });
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toBe('client@g-hotel.test');
    for (const part of [number, 'room 101', '2040-02-01', '180.000 TND']) {
      expect(mails[0].text).toContain(part);
    }
  });

  it('refuses a price that changed since it was shown', async () => {
    const body = stay('2040-03-01', '2040-03-03');
    const res = await post({ ...body, expectedTotalMillimes: 1 }).expect(409);
    expect(res.body.message).toContain('price has changed');
    expect(
      await db.manager.existsBy(Reservation, { checkIn: '2040-03-01' }),
    ).toBe(false);
    expect(mails).toEqual([]);
  });

  it('gives the room to only one of many simultaneous bookings', async () => {
    const body = {
      ...stay('2040-04-01', '2040-04-03'),
      expectedTotalMillimes: 180_000,
    };
    const statuses = await Promise.all(
      Array.from(
        { length: 8 },
        async (_, i) => (await post(body, i % 2 ? client : other)).status,
      ),
    );
    expect(statuses.sort()).toEqual([201, ...Array<number>(7).fill(409)]);
    expect(
      await db.manager.countBy(Reservation, { checkIn: '2040-04-01' }),
    ).toBe(1);
    expect(mails).toHaveLength(1);
  });

  it('refuses an overlap, but not an arrival on a departure day', async () => {
    const total = { expectedTotalMillimes: 180_000 };
    await book({ ...stay('2040-05-10', '2040-05-12'), ...total });
    const overlap = stay('2040-05-11', '2040-05-13');
    await quote(overlap).expect(409);
    await post({ ...overlap, ...total }).expect(409);
    await book({ ...stay('2040-05-12', '2040-05-14'), ...total });
    await book({ ...stay('2040-05-08', '2040-05-10'), ...total });
  });

  it('refuses a room that is too small, unknown or deleted', async () => {
    const dates = ['2040-06-01', '2040-06-03'] as const;
    const total = { expectedTotalMillimes: 180_000 };
    const refuse = async (others: object, status: number) => {
      await quote(stay(...dates, others)).expect(status);
      await post({ ...stay(...dates, others), ...total }).expect(status);
    };
    await refuse({ guests: 2 }, 400);
    await refuse({ roomId: 999_999 }, 404);
    await db.manager.softDelete(Room, { id: rooms['102'].id });
    await refuse({ roomId: rooms['102'].id }, 404);
    await db.manager.restore(Room, { id: rooms['102'].id });
  });

  it.each([
    [{ checkIn: '2020-01-01' }],
    [{ checkOut: '2040-07-01' }],
    [{ checkOut: '2040-08-01' }],
    [{ checkIn: 'soon' }],
    [{ guests: 0 }],
    [{ roomId: 'one' }],
    [{ expectedTotalMillimes: undefined }],
    [{ totalMillimes: 1 }],
    [{ userId: 1 }],
    [{ status: 'cancelled' }],
  ])('refuses the booking %j', async (wrong) => {
    await post({
      ...stay('2040-07-01', '2040-07-03'),
      expectedTotalMillimes: 180_000,
      ...wrong,
    }).expect(400);
  });

  it('hides a reservation from the other clients', async () => {
    const { id } = await book({
      ...stay('2040-08-01', '2040-08-03'),
      expectedTotalMillimes: 180_000,
    });
    const read = (cookie: string) =>
      http().get(`/api/reservations/${id}`).set('Cookie', cookie);
    await read(client).expect(200);
    await read(other).expect(404);
  });

  describe('changing or cancelling', () => {
    const total = (expectedTotalMillimes: number) => ({
      expectedTotalMillimes,
    });
    const put = (id: number, body: object, cookie = client) =>
      http().put(`/api/reservations/${id}`).send(body).set('Cookie', cookie);
    const cancel = (id: number, cookie = client) =>
      http().post(`/api/reservations/${id}/cancel`).set('Cookie', cookie);
    const options = (id: number, query: object, cookie = client) =>
      http()
        .get(`/api/reservations/${id}/options`)
        .query(query)
        .set('Cookie', cookie);
    /** The day `offset` days from today at the hotel. */
    const day = (offset: number) => {
      const date = new Date(`${hotelToday()}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + offset);
      return date.toISOString().slice(0, 10);
    };

    it('moves to dates that overlap its own, at the new price', async () => {
      const { id, number } = await book({
        ...stay('2041-01-10', '2041-01-12'),
        ...total(180_000),
      });
      const res = await put(id, {
        ...stay('2041-01-11', '2041-01-14'),
        ...total(270_000),
      }).expect(200);
      expect(res.body.reservation).toMatchObject({
        id,
        number,
        checkIn: '2041-01-11',
        checkOut: '2041-01-14',
        totalMillimes: 270_000,
        canChange: true,
      });
      expect(
        (res.body.reservation as View).nights.map(({ night }) => night),
      ).toEqual(['2041-01-11', '2041-01-12', '2041-01-13']);
      // The night left behind can be booked again.
      await quote(stay('2041-01-10', '2041-01-11')).expect(200);
    });

    it('moves to another room, and frees the first', async () => {
      const { id } = await book({
        ...stay('2041-02-01', '2041-02-03'),
        ...total(180_000),
      });
      const res = await put(id, {
        ...stay('2041-02-01', '2041-02-03', {
          roomId: rooms['301'].id,
          guests: 3,
        }),
        ...total(640_000),
      }).expect(200);
      expect(res.body.reservation).toMatchObject({
        room: { number: '301' },
        guests: 3,
        totalMillimes: 640_000,
      });
      await quote(stay('2041-02-01', '2041-02-03')).expect(200);
    });

    it('refuses a taken room, a wrong total or too many guests, and changes nothing', async () => {
      const { id } = await book({
        ...stay('2041-03-01', '2041-03-03'),
        ...total(180_000),
      });
      await book(
        { ...stay('2041-03-05', '2041-03-07'), ...total(180_000) },
        other,
      );
      const read = async () =>
        (
          await http()
            .get(`/api/reservations/${id}`)
            .set('Cookie', client)
            .expect(200)
        ).body as object;
      const before = await read();
      await put(id, {
        ...stay('2041-03-04', '2041-03-06'),
        ...total(180_000),
      }).expect(409);
      await put(id, {
        ...stay('2041-03-02', '2041-03-04'),
        ...total(1),
      }).expect(409);
      await put(id, {
        ...stay('2041-03-01', '2041-03-03', { guests: 2 }),
        ...total(180_000),
      }).expect(400);
      expect(await read()).toEqual(before);
    });

    it('keeps the frozen price when only the guests change', async () => {
      const roomId = rooms['301'].id;
      const body = stay('2041-04-01', '2041-04-03', { roomId });
      const { id } = await book({ ...body, ...total(640_000) });
      await db.manager.update(
        Room,
        { id: roomId },
        { pricePerNightMillimes: 400_000 },
      );
      const dates = { checkIn: '2041-04-01', checkOut: '2041-04-03' };
      const res = await options(id, { ...dates, guests: 3 }).expect(200);
      expect(res.body.rooms).toMatchObject([
        { number: '301', stay: { totalMillimes: 640_000 } },
      ]);
      await put(id, { ...body, guests: 3, ...total(640_000) }).expect(200);
      // Another night: every night is priced again.
      await put(id, {
        ...body,
        checkOut: '2041-04-04',
        ...total(1_200_000),
      }).expect(200);
      await db.manager.update(
        Room,
        { id: roomId },
        { pricePerNightMillimes: 320_000 },
      );
    });

    it('offers its own room, but not those taken by others', async () => {
      const { id } = await book({
        ...stay('2041-05-01', '2041-05-03'),
        ...total(180_000),
      });
      await book(
        {
          ...stay('2041-05-02', '2041-05-04', { roomId: rooms['102'].id }),
          ...total(190_000),
        },
        other,
      );
      const query = {
        checkIn: '2041-05-02',
        checkOut: '2041-05-04',
        guests: 1,
      };
      const res = await options(id, query).expect(200);
      const numbers = (res.body.rooms as { number: string }[]).map(
        ({ number }) => number,
      );
      expect(numbers).toContain('101');
      expect(numbers).not.toContain('102');
      await options(id, query, other).expect(404);
    });

    it('cancels, frees the dates, tells the client and keeps the reservation', async () => {
      const body = { ...stay('2041-06-01', '2041-06-03'), ...total(180_000) };
      const { id, number } = await book(body);
      mails.splice(0);
      const res = await cancel(id).expect(200);
      expect(res.body.reservation).toMatchObject({
        id,
        status: 'cancelled',
        canChange: false,
        totalMillimes: 180_000,
      });
      expect(mails).toHaveLength(1);
      expect(mails[0]).toMatchObject({
        to: 'client@g-hotel.test',
        subject: `Your reservation ${number} is cancelled`,
      });
      const saved = await db.manager.findOneByOrFail(Reservation, { id });
      expect(saved.cancelledAt).toBeInstanceOf(Date);

      await cancel(id).expect(409);
      await put(id, body).expect(409);
      expect(mails).toHaveLength(1);
      await book(body, other);
    });

    it('sends one e-mail for two simultaneous cancellations', async () => {
      const { id } = await book({
        ...stay('2041-07-01', '2041-07-03'),
        ...total(180_000),
      });
      mails.splice(0);
      const statuses = await Promise.all(
        [1, 2].map(async () => (await cancel(id)).status),
      );
      expect(statuses.sort()).toEqual([200, 409]);
      expect(mails).toHaveLength(1);
    });

    it('is refused less than 48 hours before the arrival day', async () => {
      const roomId = rooms['301'].id;
      const soon = {
        ...stay(day(2), day(3), { roomId }),
        ...total(320_000),
      };
      const { id: late } = await book(soon);
      await cancel(late).expect(409);
      await put(late, { ...soon, guests: 2 }).expect(409);
      await options(late, {
        checkIn: day(5),
        checkOut: day(6),
        guests: 1,
      }).expect(409);

      const { id: early } = await book({
        ...stay(day(3), day(4), { roomId }),
        ...total(320_000),
      });
      await cancel(early).expect(200);
    });

    it('is refused once the guest has arrived', async () => {
      const { id } = await book({
        ...stay('2041-08-01', '2041-08-03'),
        ...total(180_000),
      });
      await db.manager.update(
        Reservation,
        { id },
        { status: ReservationStatus.CheckedIn },
      );
      await cancel(id).expect(409);
    });

    it('is for its owner only', async () => {
      const body = { ...stay('2041-09-01', '2041-09-03'), ...total(180_000) };
      const { id } = await book(body);
      await cancel(id, other).expect(404);
      await put(id, body, other).expect(404);
      await cancel(id, admin).expect(403);
      await cancel(id, '').expect(401);
      await cancel(id).expect(200);
    });
  });

  describe('the history', () => {
    interface History {
      upcoming: View[];
      past: View[];
      cancelled: View[];
    }
    const history = async (cookie: string) =>
      (await http().get('/api/reservations').set('Cookie', cookie).expect(200))
        .body as History;
    const numbers = (views: View[]) => views.map(({ number }) => number);

    it('sorts the stays into upcoming, past and cancelled', async () => {
      const { id: userId } = await db.manager.save(User, {
        name: 'History',
        email: 'history@g-hotel.test',
        passwordHash: (
          await db.manager.findOneOrFail(User, {
            where: { email: 'client@g-hotel.test' },
            select: { id: true, passwordHash: true },
          })
        ).passwordHash,
      });
      const res = await http()
        .post('/api/auth/login')
        .send({
          email: 'history@g-hotel.test',
          motDePasse: 'mot-de-passe-seed',
        })
        .expect(200);
      const cookie = (
        res.headers['set-cookie'] as unknown as string[]
      )[0].split(';')[0];
      expect(await history(cookie)).toEqual({
        upcoming: [],
        past: [],
        cancelled: [],
      });

      const gone = await db.manager.save(Room, {
        number: '999',
        typeId: rooms['101'].typeId,
        capacity: 1,
        pricePerNightMillimes: 1000,
      });
      const add = (
        number: string,
        checkIn: string,
        checkOut: string,
        status = ReservationStatus.Confirmed,
      ) =>
        db.manager.save(Reservation, {
          number,
          roomId: gone.id,
          userId,
          checkIn,
          checkOut,
          guests: 1,
          status,
          source: ReservationSource.Online,
          totalMillimes: 1000,
        });
      await add('LATER', '2042-02-01', '2042-02-02');
      await add('NEXT', '2042-01-01', '2042-01-02');
      await add(
        'OLD',
        '2020-01-01',
        '2020-01-02',
        ReservationStatus.CheckedOut,
      );
      await add('RECENT', '2021-01-01', '2021-01-02');
      await add(
        'STAYING',
        '2022-01-01',
        '2022-01-02',
        ReservationStatus.CheckedIn,
      );
      await add('NO', '2042-01-01', '2042-01-02', ReservationStatus.Cancelled);
      await db.manager.softDelete(Room, { id: gone.id });

      const found = await history(cookie);
      expect(numbers(found.upcoming)).toEqual(['STAYING', 'NEXT', 'LATER']);
      expect(numbers(found.past)).toEqual(['RECENT', 'OLD']);
      expect(numbers(found.cancelled)).toEqual(['NO']);
      expect(found.upcoming[1]).toMatchObject({
        checkIn: '2042-01-01',
        checkOut: '2042-01-02',
        room: { number: '999', type: { name: 'Simple' } },
        totalMillimes: 1000,
        status: 'confirmed',
        canChange: true,
      });
      expect(found.upcoming[0]).toMatchObject({ canChange: false });
    });

    it('only has the client’s own reservations', async () => {
      const all = async (cookie: string) =>
        numbers(Object.values(await history(cookie)).flat() as View[]);
      const [mine, theirs] = [await all(client), await all(other)];
      expect(mine).toContain('TEST-0001');
      // Booked at the desk, for a guest without an account.
      expect(mine).not.toContain('TEST-0002');
      expect(theirs.length).toBeGreaterThan(0);
      expect(mine.filter((number) => theirs.includes(number))).toEqual([]);
    });

    it('is for clients only', async () => {
      const get = (cookie: string) =>
        http().get('/api/reservations').set('Cookie', cookie);
      await get('').expect(401);
      await get(receptionist).expect(403);
      await get(admin).expect(403);
    });
  });

  describe('at the desk', () => {
    const URL = '/api/reception/reservations';
    const desk = (body: object, cookie = receptionist) =>
      http().post(URL).send(body).set('Cookie', cookie);
    const clients = (query: object, cookie = receptionist) =>
      http().get('/api/reception/clients').query(query).set('Cookie', cookie);
    const guest = { guestName: ' Walk-in ', guestPhone: '+216 20 000 009' };
    const body = (month: string, others: object) => ({
      ...stay(`2043-${month}-01`, `2043-${month}-03`),
      expectedTotalMillimes: 180_000,
      source: 'on_site',
      ...others,
    });

    it('is for the staff only', async () => {
      for (const [cookie, status] of [
        ['', 401],
        [client, 403],
      ] as const) {
        await desk(body('01', guest), cookie).expect(status);
        await clients({}, cookie).expect(status);
        await http()
          .get(`${URL}/quote`)
          .query(stay('2043-01-01', '2043-01-03'))
          .set('Cookie', cookie)
          .expect(status);
      }
    });

    it('books for a guest, and keeps the source and who booked', async () => {
      const res = await desk(body('02', { ...guest, source: 'phone' })).expect(
        201,
      );
      const { id: createdById } = await db.manager.findOneByOrFail(User, {
        email: 'reception@g-hotel.test',
      });
      const { id } = res.body.reservation as View;
      expect(
        await db.manager.findOneByOrFail(Reservation, { id }),
      ).toMatchObject({
        userId: null,
        guestName: 'Walk-in',
        guestPhone: '+216 20 000 009',
        source: ReservationSource.Phone,
        createdById,
        totalMillimes: 180_000,
      });
      // Same rules as online.
      await desk(body('02', guest)).expect(409);
      await desk(body('03', { ...guest, expectedTotalMillimes: 1 })).expect(
        409,
      );
    });

    it('books for a client found by name, e-mail or phone, who then sees it', async () => {
      for (const query of ['client t', 'CLIENT@g', '20 000 001']) {
        const res = await clients({ query }).expect(200);
        expect(res.body.clients).toEqual([
          {
            id: expect.any(Number) as number,
            nom: 'Client Test',
            email: 'client@g-hotel.test',
            telephone: '+216 20 000 001',
          },
        ]);
      }
      expect((await clients({ query: '%' })).body.clients).toEqual([]);
      const [{ id: userId }] = (await clients({ query: 'client t' })).body
        .clients as { id: number }[];
      const res = await desk(body('04', { userId }), admin).expect(201);
      const { id } = res.body.reservation as View;
      await http()
        .get(`/api/reservations/${id}`)
        .set('Cookie', client)
        .expect(200);
    });

    it('refuses an incomplete or mixed customer, and accounts of the staff', async () => {
      const staff = await db.manager.findOneByOrFail(User, {
        email: 'reception@g-hotel.test',
      });
      await desk(body('05', {})).expect(400);
      await desk(body('05', { guestName: 'Only a name' })).expect(400);
      await desk(body('05', { ...guest, source: 'online' })).expect(400);
      await desk(body('05', { ...guest, userId: 1 })).expect(400);
      await desk(body('05', { userId: staff.id })).expect(404);
    });
  });

  it('can also book for a guest without an account (GH-17)', async () => {
    const { id } = await app.get(ReservationsService).book({
      ...stay('2040-09-01', '2040-09-03'),
      customer: { guestName: 'Walk-in', guestPhone: '+216 20 000 009' },
      source: ReservationSource.Phone,
    });
    expect(await db.manager.findOneByOrFail(Reservation, { id })).toMatchObject(
      {
        userId: null,
        guestName: 'Walk-in',
        source: ReservationSource.Phone,
        status: ReservationStatus.Confirmed,
        totalMillimes: 180_000,
      },
    );
  });
});
