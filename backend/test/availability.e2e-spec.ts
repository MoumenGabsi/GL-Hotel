import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { hotelToday } from '../src/common/hotel-date.js';
import {
  Amenity,
  DiscountType,
  Promotion,
  Reservation,
  ReservationSource,
  ReservationStatus,
  Room,
  RoomStatus,
} from '../src/database/entities/index.js';
import { seed } from '../src/database/seed.js';
import { AvailabilityService } from '../src/modules/availability/availability.service.js';
import { createTestDatabase } from './test-database.js';

describe('Availability (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let drop: () => Promise<void>;
  let availability: AvailabilityService;
  let admin: string;
  let receptionist: string;
  let client: string;
  let rooms: Record<string, Room>;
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
    availability = app.get(AvailabilityService);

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

  interface Found {
    number: string;
    stay: { totalMillimes: number; usualTotalMillimes: number };
  }
  const get = (query: object, cookie = client) =>
    request(app.getHttpServer())
      .get('/api/availability')
      .query(query)
      .set('Cookie', cookie);
  const search = async (checkIn: string, checkOut: string, guests = 1) =>
    (await get({ checkIn, checkOut, guests }).expect(200)).body
      .rooms as Found[];
  const numbers = async (checkIn: string, checkOut: string, guests = 1) =>
    (await search(checkIn, checkOut, guests)).map(({ number }) => number);
  /** Far from the seeded stays and promotion. */
  const book = (
    number: string,
    checkIn: string,
    checkOut: string,
    status = ReservationStatus.Confirmed,
  ) =>
    db.manager.save(Reservation, {
      number: `GH12-${++counter}`,
      roomId: rooms[number].id,
      guestName: 'Guest',
      guestPhone: '+216 20 000 000',
      checkIn,
      checkOut,
      guests: 1,
      status,
      source: ReservationSource.Phone,
      totalMillimes: 1000,
    });

  it('is for logged-in users, whatever their role', async () => {
    const query = { checkIn: '2040-01-01', checkOut: '2040-01-02', guests: 1 };
    await get(query, '').expect(401);
    for (const cookie of [client, receptionist, admin]) {
      await get(query, cookie).expect(200);
    }
  });

  it('describes the free rooms, the cheapest stay first', async () => {
    const found = await search('2040-01-01', '2040-01-04');
    expect(found.map(({ number }) => number)).toEqual([
      '101',
      '102',
      '201',
      '202',
      '301',
    ]);
    expect(found[0]).toEqual({
      id: rooms['101'].id,
      number: '101',
      type: { id: rooms['101'].typeId, name: 'Simple' },
      capacity: 1,
      description: '',
      pricePerNightMillimes: 90_000,
      amenities: [{ id: expect.any(Number) as number, name: 'Wi-Fi' }],
      photos: [],
      stay: { totalMillimes: 270_000, usualTotalMillimes: 270_000 },
    });
  });

  it('keeps only the rooms large enough', async () => {
    expect(await numbers('2040-01-01', '2040-01-02', 2)).toEqual([
      '201',
      '202',
      '301',
    ]);
    expect(await numbers('2040-01-01', '2040-01-02', 4)).toEqual(['301']);
    expect(await numbers('2040-01-01', '2040-01-02', 5)).toEqual([]);
  });

  describe('with a stay from the 10th to the 15th', () => {
    beforeAll(() => book('101', '2040-02-10', '2040-02-15'));

    it.each([
      ['2040-02-08', '2040-02-11', 'over its start'],
      ['2040-02-14', '2040-02-17', 'over its end'],
      ['2040-02-11', '2040-02-13', 'inside it'],
      ['2040-02-08', '2040-02-20', 'around it'],
      ['2040-02-10', '2040-02-15', 'on the same dates'],
      ['2040-02-14', '2040-02-15', 'on its last night'],
    ])('hides the room from %s to %s, %s', async (checkIn, checkOut) => {
      expect(await numbers(checkIn, checkOut)).not.toContain('101');
      expect(
        await availability.isFree(rooms['101'].id, checkIn, checkOut),
      ).toBe(false);
    });

    it.each([
      ['2040-02-08', '2040-02-10', 'leaving when it starts'],
      ['2040-02-15', '2040-02-17', 'arriving when it ends'],
    ])('shows the room from %s to %s, %s', async (checkIn, checkOut) => {
      expect(await numbers(checkIn, checkOut)).toContain('101');
      expect(
        await availability.isFree(rooms['101'].id, checkIn, checkOut),
      ).toBe(true);
      // The database agrees: the booking goes through.
      const { id } = await book('101', checkIn, checkOut);
      await db.manager.delete(Reservation, { id });
    });
  });

  it('hides a room taken for only one night of the stay', async () => {
    await book('102', '2040-03-03', '2040-03-04');
    expect(await numbers('2040-03-01', '2040-03-08')).not.toContain('102');
  });

  it.each([
    [ReservationStatus.Confirmed, false],
    [ReservationStatus.CheckedIn, false],
    [ReservationStatus.CheckedOut, false],
    [ReservationStatus.Cancelled, true],
  ])('with a %s stay, the room is free: %s', async (status, free) => {
    const { id } = await book('202', '2040-04-01', '2040-04-05', status);
    const found = await numbers('2040-04-02', '2040-04-03');
    expect(found.includes('202')).toBe(free);
    await db.manager.delete(Reservation, { id });
  });

  it('ignores the current status of the rooms', async () => {
    for (const status of Object.values(RoomStatus)) {
      await db.manager.update(Room, { id: rooms['301'].id }, { status });
      expect(await numbers('2040-05-01', '2040-05-02')).toContain('301');
    }
  });

  it('ignores the reservation being moved, but not the others', async () => {
    const moved = await book('301', '2040-06-01', '2040-06-05');
    await book('301', '2040-06-07', '2040-06-09');
    const options = { exceptReservationId: moved.id };
    const free = (checkOut: string) =>
      availability.isFree(rooms['301'].id, '2040-06-02', checkOut, options);
    expect(await free('2040-06-07')).toBe(true);
    expect(await free('2040-06-08')).toBe(false);
  });

  it('gives the total with promotions, night by night, and without', async () => {
    const promotion = await db.manager.save(Promotion, {
      name: 'July',
      discountType: DiscountType.Percentage,
      discountValue: 50,
      startsOn: '2040-07-02',
      endsOn: '2040-07-02',
      rooms: [{ id: rooms['301'].id }],
      roomTypes: [],
    });
    const found = await search('2040-07-01', '2040-07-04', 3);
    expect(found.map(({ stay }) => stay)).toEqual([
      { totalMillimes: 800_000, usualTotalMillimes: 960_000 },
    ]);
    await db.manager.delete(Promotion, { id: promotion.id });
  });

  describe('with filters', () => {
    let amenities: Record<string, number>;
    const filter = async (filters: object, dates = {}) => {
      const stay = { checkIn: '2040-07-10', checkOut: '2040-07-12', guests: 1 };
      const res = await get({ ...stay, ...dates, ...filters }).expect(200);
      return (res.body.rooms as Found[]).map(({ number }) => number);
    };

    beforeAll(async () => {
      amenities = Object.fromEntries(
        (await db.manager.find(Amenity)).map(({ id, name }) => [name, id]),
      );
    });

    it('keeps the prices per night in the range, limits included', async () => {
      const range = (minPriceMillimes?: number, maxPriceMillimes?: number) =>
        filter({ minPriceMillimes, maxPriceMillimes });
      expect(await range(95_000, 165_000)).toEqual(['102', '201', '202']);
      expect(await range(95_001, 164_999)).toEqual(['201']);
      expect(await range(165_000)).toEqual(['202', '301']);
      expect(await range(undefined, 90_000)).toEqual(['101']);
      expect(await range(0, 0)).toEqual([]);
    });

    it('compares the price with promotions, averaged over the nights', async () => {
      const promotion = await db.manager.save(Promotion, {
        name: 'One night',
        discountType: DiscountType.Percentage,
        discountValue: 50,
        startsOn: '2040-07-20',
        endsOn: '2040-07-20',
        rooms: [{ id: rooms['301'].id }],
        roomTypes: [],
      });
      // 160 + 320 + 320 TND: 266.666... a night.
      const dates = { checkIn: '2040-07-20', checkOut: '2040-07-23' };
      expect(await filter({ minPriceMillimes: 266_666 }, dates)).toEqual([
        '301',
      ]);
      expect(await filter({ minPriceMillimes: 266_667 }, dates)).toEqual([]);
      await db.manager.delete(Promotion, { id: promotion.id });
    });

    it('keeps one type', async () => {
      expect(await filter({ typeId: rooms['201'].typeId })).toEqual([
        '201',
        '202',
      ]);
      expect(await filter({ typeId: 999_999 })).toEqual([]);
    });

    it('keeps the rooms that have all the amenities', async () => {
      const having = (...names: string[]) =>
        filter({ amenityIds: names.map((name) => amenities[name]) });
      expect(await having('Télévision')).toEqual(['102', '301']);
      expect(await having('Climatisation', 'Vue mer')).toEqual(['202', '301']);
      expect(await having('Télévision', 'Vue mer')).toEqual(['301']);
      expect(await filter({ amenityIds: [999_999] })).toEqual([]);
    });

    it('combines every filter with the dates and guests', async () => {
      const all = {
        guests: 2,
        typeId: rooms['201'].typeId,
        amenityIds: [amenities['Climatisation'], amenities['Wi-Fi']],
        minPriceMillimes: 100_000,
        maxPriceMillimes: 160_000,
      };
      expect(await filter(all)).toEqual(['201']);
      const { id } = await book('201', '2040-07-11', '2040-07-13');
      expect(await filter(all)).toEqual([]);
      await db.manager.delete(Reservation, { id });
    });
  });

  it.each([
    [{ checkIn: undefined }],
    [{ checkOut: undefined }],
    [{ guests: undefined }],
    [{ checkIn: '2040-02-30' }],
    [{ checkIn: '01/08/2040' }],
    [{ checkIn: '2020-01-01' }],
    [{ checkOut: '2040-08-01' }],
    [{ checkOut: '2040-07-31' }],
    [{ checkOut: '2040-09-01' }],
    [{ guests: 0 }],
    [{ guests: 1.5 }],
    [{ guests: 'two' }],
    [{ guests: '' }],
    [{ guests: 101 }],
    [{ status: 'free' }],
    [{ minPriceMillimes: -1 }],
    [{ minPriceMillimes: 1.5 }],
    [{ maxPriceMillimes: 'cheap' }],
    [{ maxPriceMillimes: 2_147_483_648 }],
    [{ minPriceMillimes: 2, maxPriceMillimes: 1 }],
    [{ typeId: 0 }],
    [{ typeId: 'Double' }],
    [{ amenityIds: 'wifi' }],
    [{ amenityIds: '' }],
    [{ amenityIds: [1, 1] }],
    [{ amenityIds: [1, 0] }],
  ])('refuses the search %j', async (wrong) => {
    const right = { checkIn: '2040-08-01', checkOut: '2040-08-31', guests: 1 };
    await get(right).expect(200);
    await get({ ...right, ...wrong }).expect(400);
  });

  it('accepts an arrival today', async () => {
    const today = hotelToday();
    const tomorrow = new Date(`${today}T00:00:00Z`);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const checkOut = tomorrow.toISOString().slice(0, 10);
    // 201 has a guest until the day after tomorrow.
    expect(await numbers(today, checkOut)).not.toContain('201');
  });

  it('leaves out deleted rooms', async () => {
    await db.manager.softDelete(Room, { id: rooms['102'].id });
    expect(await numbers('2040-10-01', '2040-10-02')).not.toContain('102');
  });
});
