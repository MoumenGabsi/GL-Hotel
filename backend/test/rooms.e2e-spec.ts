import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { hotelToday } from '../src/common/hotel-date.js';
import {
  Amenity,
  Reservation,
  ReservationSource,
  ReservationStatus,
  Room,
  RoomPhoto,
  RoomType,
} from '../src/database/entities/index.js';
import { seed } from '../src/database/seed.js';
import { createTestDatabase } from './test-database.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const MISSING_ID = 999_999;

function day(offset: number): string {
  const date = new Date(`${hotelToday()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

describe('Rooms (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let drop: () => Promise<void>;
  let uploads: string;
  let admin: string;
  let receptionist: string;
  let client: string;
  let typeId: number;
  let counter = 0;
  const { DB_NAME: devDatabase, UPLOADS_DIR: devUploads } = process.env;

  beforeAll(async () => {
    const database = await createTestDatabase();
    ({ db, drop } = database);
    uploads = await mkdtemp(join(tmpdir(), 'g-hotel-photos-'));
    process.env.DB_NAME = database.name;
    process.env.UPLOADS_DIR = uploads;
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
    typeId = (await db.manager.findOneByOrFail(RoomType, { name: 'Double' }))
      .id;
  });

  afterAll(async () => {
    await app?.close();
    await drop?.();
    if (uploads) await rm(uploads, { recursive: true, force: true });
    const restore = (name: string, value: string | undefined) => {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    };
    restore('DB_NAME', devDatabase);
    restore('UPLOADS_DIR', devUploads);
  });

  type Method = 'get' | 'post' | 'patch' | 'delete';
  const call = (method: Method, path: string, cookie = admin) =>
    request(app.getHttpServer())[method](`/api/${path}`).set('Cookie', cookie);
  const details = (changes: object = {}) => ({
    number: `N${++counter}`,
    typeId,
    capacity: 2,
    description: 'Quiet, on the garden side.',
    pricePerNightMillimes: 150_500,
    ...changes,
  });
  const createRoom = async (changes: object = {}) =>
    (await call('post', 'rooms').send(details(changes)).expect(201)).body
      .room as { id: number; number: string };
  const upload = (roomId: number, files: Buffer[], cookie = admin) => {
    const req = call('post', `rooms/${roomId}/photos`, cookie);
    files.forEach((file) => req.attach('photos', file, 'photo.png'));
    return req;
  };
  const book = (
    roomId: number,
    from: number,
    to: number,
    status = ReservationStatus.Confirmed,
  ) => ({
    number: `R${++counter}`,
    roomId,
    guestName: 'Test',
    guestPhone: '+216 20 000 000',
    checkIn: day(from),
    checkOut: day(to),
    guests: 1,
    source: ReservationSource.Phone,
    totalMillimes: 1000,
    status,
  });

  describe('access', () => {
    const writes: [Method, string][] = [
      ['post', 'rooms'],
      ['patch', 'rooms/1'],
      ['delete', 'rooms/1'],
      ['post', 'rooms/1/photos'],
      ['delete', 'rooms/1/photos/1'],
    ];

    it.each(writes)('keeps %s %s for administrators', async (method, path) => {
      await call(method, path, '').expect(401);
      await call(method, path, client).expect(403);
      await call(method, path, receptionist).expect(403);
    });

    it.each(['rooms', 'rooms/1', 'room-types'])(
      'lets any logged-in user, and nobody else, read %s',
      async (path) => {
        await call('get', path, '').expect(401);
        await call('get', path, client).expect(200);
      },
    );
  });

  describe('creating and changing', () => {
    it('creates a room and shows it in the list', async () => {
      const sent = details({ number: '  A-1 ' });
      const { body } = await call('post', 'rooms').send(sent).expect(201);
      expect(body.room).toEqual({
        id: expect.any(Number) as number,
        number: 'A-1',
        type: { id: typeId, name: 'Double' },
        capacity: 2,
        description: sent.description,
        pricePerNightMillimes: 150_500,
        // The seed takes 10 % off double rooms.
        currentOffer: {
          name: 'Offre Double -10 %',
          endsOn: expect.any(String) as string,
          priceMillimes: 135_450,
        },
        amenities: [],
        photos: [],
      });
      const list = await call('get', 'rooms').expect(200);
      expect(list.body.rooms).toContainEqual(body.room);
    });

    it('accepts a room without a description', async () => {
      const { body } = await call('post', 'rooms')
        .send(details({ description: undefined }))
        .expect(201);
      expect(body.room.description).toBe('');
    });

    it.each([
      { number: '   ' },
      { number: 'x'.repeat(21) },
      { number: 101 },
      { typeId: undefined },
      { typeId: MISSING_ID },
      { capacity: 0 },
      { capacity: 1.5 },
      { capacity: '2' },
      { pricePerNightMillimes: 0 },
      { pricePerNightMillimes: 3_000_000_000 },
      { description: 'x'.repeat(2001) },
      { status: 'occupied' },
    ])('refuses to create an invalid room: %j', async (wrong) => {
      await call('post', 'rooms').send(details(wrong)).expect(400);
    });

    it('refuses a number already used, on creation and on change', async () => {
      const first = await createRoom();
      const second = await createRoom();
      const { number } = first;
      await call('post', 'rooms').send(details({ number })).expect(409);
      await call('patch', `rooms/${second.id}`).send({ number }).expect(409);
      // Its own number is not a duplicate.
      await call('patch', `rooms/${first.id}`).send({ number }).expect(200);
    });

    it('creates only one of several simultaneous rooms with one number', async () => {
      const same = details();
      const results = await Promise.all(
        [1, 2, 3].map(() => call('post', 'rooms').send(same)),
      );
      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        201, 409, 409,
      ]);
    });

    it('changes only the fields sent', async () => {
      const room = await createRoom();
      const type = await db.manager.findOneByOrFail(RoomType, {
        name: 'Suite',
      });
      const { body } = await call('patch', `rooms/${room.id}`)
        .send({ typeId: type.id, pricePerNightMillimes: 99_000 })
        .expect(200);
      expect(body.room).toEqual({
        ...room,
        type: { id: type.id, name: 'Suite' },
        pricePerNightMillimes: 99_000,
        currentOffer: null,
      });
      await call('patch', `rooms/${room.id}`).send({}).expect(200);
    });

    it.each([
      { number: null },
      { description: null },
      { capacity: -1 },
      { typeId: MISSING_ID },
      { deletedAt: null },
    ])('refuses an invalid change: %j', async (wrong) => {
      const { id } = await createRoom();
      await call('patch', `rooms/${id}`).send(wrong).expect(400);
    });

    it('answers 404 for an unknown room and 400 for an impossible id', async () => {
      await call('get', `rooms/${MISSING_ID}`).expect(404);
      await call('patch', `rooms/${MISSING_ID}`)
        .send({ capacity: 1 })
        .expect(404);
      await call('delete', `rooms/${MISSING_ID}`).expect(404);
      await upload(MISSING_ID, [PNG]).expect(404);
      await call('get', 'rooms/99999999999').expect(400);
      await call('get', 'rooms/abc').expect(400);
    });
  });

  describe('amenities', () => {
    const amenities = async (...names: string[]) => {
      const all = await db.manager.find(Amenity);
      return names.map((name) => {
        const { id } = all.find((amenity) => amenity.name === name)!;
        return { id, name };
      });
    };
    const ids = (list: { id: number }[]) => list.map(({ id }) => id);

    it('gives a room several amenities, listed by name everywhere', async () => {
      const [airCon, seaView, wifi] = await amenities(
        'Climatisation',
        'Vue mer',
        'Wi-Fi',
      );
      const { body } = await call('post', 'rooms')
        .send(details({ amenityIds: ids([wifi, airCon, seaView]) }))
        .expect(201);
      expect(body.room.amenities).toEqual([airCon, seaView, wifi]);
      const list = await call('get', 'rooms', client).expect(200);
      expect(list.body.rooms).toContainEqual(body.room);
    });

    it('replaces the list when it is sent, and only then', async () => {
      const [wifi, tv, seaView] = await amenities(
        'Wi-Fi',
        'Télévision',
        'Vue mer',
      );
      const { id } = await createRoom({ amenityIds: ids([wifi, tv]) });
      const change = async (sent: object) =>
        (await call('patch', `rooms/${id}`).send(sent).expect(200)).body.room
          .amenities as unknown;
      expect(await change({ capacity: 3 })).toEqual([tv, wifi]);
      expect(await change({ amenityIds: ids([wifi, seaView]) })).toEqual([
        seaView,
        wifi,
      ]);
      expect(await change({ amenityIds: [] })).toEqual([]);
    });

    it.each([
      { amenityIds: null },
      { amenityIds: 1 },
      { amenityIds: ['1'] },
      { amenityIds: [1, 1] },
      { amenityIds: [0] },
    ])('refuses an invalid list: %j', async (wrong) => {
      const { id } = await createRoom();
      await call('patch', `rooms/${id}`).send(wrong).expect(400);
      await call('post', 'rooms').send(details(wrong)).expect(400);
    });

    it('refuses an unknown amenity and saves nothing', async () => {
      const wrong = { amenityIds: [MISSING_ID] };
      const sent = details(wrong);
      const res = await call('post', 'rooms').send(sent).expect(400);
      expect(res.body.message).toBe('One of these amenities does not exist.');
      expect(await db.manager.existsBy(Room, { number: sent.number })).toBe(
        false,
      );
      const { id } = await createRoom({ capacity: 2 });
      await call('patch', `rooms/${id}`)
        .send({ ...wrong, capacity: 4 })
        .expect(400);
      expect(await db.manager.findOneByOrFail(Room, { id })).toMatchObject({
        capacity: 2,
      });
    });
  });

  describe('deleting', () => {
    it.each([
      ['confirmed, upcoming', 5, 7, ReservationStatus.Confirmed],
      ['confirmed, in progress', -1, 1, ReservationStatus.Confirmed],
      ['confirmed, ending today', -1, 0, ReservationStatus.Confirmed],
      ['checked in', -1, 1, ReservationStatus.CheckedIn],
      ['checked in, overdue', -4, -2, ReservationStatus.CheckedIn],
    ])('refuses with a stay %s', async (_, from, to, status) => {
      const { id } = await createRoom();
      await db.manager.insert(Reservation, book(id, from, to, status));
      const res = await call('delete', `rooms/${id}`).expect(409);
      expect(res.body.message).toMatch(/reservations/);
      await call('get', `rooms/${id}`).expect(200);
    });

    it.each([
      ['cancelled', 5, 7, ReservationStatus.Cancelled],
      ['checked out early', -1, 1, ReservationStatus.CheckedOut],
      ['confirmed, past', -4, -2, ReservationStatus.Confirmed],
    ])('allows it with a stay %s', async (_, from, to, status) => {
      const { id } = await createRoom();
      await db.manager.insert(Reservation, book(id, from, to, status));
      await call('delete', `rooms/${id}`).expect(204);
    });

    it('hides the room, keeps its row and frees its number', async () => {
      const room = await createRoom();
      await call('delete', `rooms/${room.id}`).expect(204);
      await call('get', `rooms/${room.id}`).expect(404);
      await call('delete', `rooms/${room.id}`).expect(404);
      const list = await call('get', 'rooms').expect(200);
      expect((list.body.rooms as Room[]).some(({ id }) => id === room.id)).toBe(
        false,
      );
      const row = await db.manager.findOne(Room, {
        where: { id: room.id },
        withDeleted: true,
      });
      expect(row?.deletedAt).toBeInstanceOf(Date);
      await createRoom({ number: room.number });
    });

    it('waits for a booking being saved, then refuses', async () => {
      const { id } = await createRoom();
      const booking = db.createQueryRunner();
      try {
        await booking.startTransaction();
        await booking.manager.insert(Reservation, book(id, 5, 7));
        const deletion = call('delete', `rooms/${id}`).then((r) => r.status);
        const waiting = () =>
          db.query(
            `SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`,
          );
        await vi.waitFor(async () => expect(await waiting()).toHaveLength(1));
        await booking.commitTransaction();
        expect(await deletion).toBe(409);
      } finally {
        if (booking.isTransactionActive) await booking.rollbackTransaction();
        await booking.release();
      }
    });
  });

  describe('photos', () => {
    it('adds photos in order, serves them, then deletes one with its file', async () => {
      const { id } = await createRoom();
      const jpeg = Buffer.concat([
        Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
        Buffer.alloc(200),
      ]);
      const webp = Buffer.from('RIFF\x24\0\0\0WEBPVP8 '.padEnd(60, '\0'));
      await upload(id, [PNG, jpeg]).expect(201);
      const { body } = await upload(id, [webp]).expect(201);
      const photos = body.room.photos as { id: number; url: string }[];
      expect(photos).toHaveLength(3);

      const types: string[] = [];
      for (const { url } of photos) {
        const res = await call('get', url.replace('/api/', ''), client);
        types.push(res.headers['content-type']);
        expect(res.headers['x-content-type-options']).toBe('nosniff');
      }
      expect(types).toEqual(['image/png', 'image/jpeg', 'image/webp']);

      const path = photos[0].url.replace('/api/', '');
      const served = await call('get', path);
      expect(Buffer.compare(served.body as Buffer, PNG)).toBe(0);
      await call('get', path, '').expect(401);

      const saved = await db.manager.findOneByOrFail(RoomPhoto, {
        id: photos[0].id,
      });
      expect(await readdir(uploads)).toContain(saved.path);
      await call('delete', path).expect(204);
      await call('get', path).expect(404);
      expect(await readdir(uploads)).not.toContain(saved.path);
    });

    it('does not reach a photo through another room or a deleted one', async () => {
      const room = await createRoom();
      const other = await createRoom();
      const { body } = await upload(room.id, [PNG]).expect(201);
      const photoId = body.room.photos[0].id as number;
      await call('get', `rooms/${other.id}/photos/${photoId}`).expect(404);
      await call('delete', `rooms/${other.id}/photos/${photoId}`).expect(404);
      await call('delete', `rooms/${room.id}`).expect(204);
      await call('get', `rooms/${room.id}/photos/${photoId}`).expect(404);
    });

    it('refuses disguised, oversized or missing files and saves nothing', async () => {
      const { id } = await createRoom();
      const before = await readdir(uploads);
      const html = Buffer.from('<script>alert(1)</script>');
      const res = await upload(id, [PNG, html]).expect(400);
      expect(res.body.message).toBe('Photos must be JPEG, PNG or WebP images.');
      const max = 5 * 1024 * 1024;
      const sized = (size: number) =>
        Buffer.concat([PNG, Buffer.alloc(size - PNG.length)]);
      await upload(id, [sized(max + 1)]).expect(413);
      await upload(id, []).expect(400);
      expect(await readdir(uploads)).toEqual(before);
      await upload(id, [sized(max)]).expect(201);
    });

    it('keeps at most 10 photos per room, even with simultaneous uploads', async () => {
      const { id } = await createRoom();
      const eleven = Array.from({ length: 11 }, () => PNG);
      await upload(id, eleven).expect(400);
      const before = (await readdir(uploads)).length;
      const results = await Promise.all([
        upload(id, eleven.slice(0, 6)),
        upload(id, eleven.slice(0, 6)),
      ]);
      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        201, 400,
      ]);
      expect(await db.manager.countBy(RoomPhoto, { roomId: id })).toBe(6);
      expect((await readdir(uploads)).length - before).toBe(6);
    });
  });
});
