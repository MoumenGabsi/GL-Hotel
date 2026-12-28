import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { DataSource, type MigrationInterface } from 'typeorm';
import { databaseOptions } from '../src/config/database.config.js';
import {
  Invoice,
  Reservation,
  ReservationSource,
  ReservationStatus,
  Room,
  RoomType,
  User,
} from '../src/database/entities/index.js';
import { seed } from '../src/database/seed.js';

if (existsSync('.env')) process.loadEnvFile('.env');

type MigrationClass = new () => MigrationInterface;

async function loadMigrations(): Promise<MigrationClass[]> {
  const folder = join(import.meta.dirname, '../src/database/migrations');
  const names = readdirSync(folder).map((file) => basename(file, '.ts'));
  const modules = await Promise.all(
    names.map(
      (name) =>
        import(`../src/database/migrations/${name}.ts`) as Promise<
          Record<string, MigrationClass>
        >,
    ),
  );
  return modules.flatMap((module) => Object.values(module));
}

// Runs in its own database, dropped at the end: development data is untouched.
describe('Database schema (e2e)', () => {
  const name = `g_hotel_test_${randomBytes(6).toString('hex')}`;
  let admin: DataSource;
  let db: DataSource;
  let room: Room;
  let user: User;
  let counter = 0;

  beforeAll(async () => {
    admin = await new DataSource({
      ...databaseOptions(),
      entities: [],
      migrations: [],
    }).initialize();
    await admin.query(`CREATE DATABASE ${name}`);
    db = await new DataSource({
      ...databaseOptions(),
      database: name,
      migrations: await loadMigrations(),
    }).initialize();
    await db.runMigrations();
  });

  afterAll(async () => {
    if (db?.isInitialized) await db.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${name}`);
      await admin.destroy();
    }
  });

  beforeEach(async () => {
    counter += 1;
    const type = await db.manager.save(RoomType, { name: `Type ${counter}` });
    room = await db.manager.save(Room, {
      number: `T${counter}`,
      typeId: type.id,
      capacity: 2,
      pricePerNightMillimes: 100_000,
    });
    user = await db.manager.save(User, {
      name: 'Test',
      email: `user${counter}@g-hotel.test`,
    });
  });

  const book = (
    number: string,
    checkIn: string,
    checkOut: string,
    details: Partial<Reservation> = {},
  ) =>
    db.manager.insert(Reservation, {
      number: `${counter}-${number}`,
      roomId: room.id,
      userId: user.id,
      checkIn,
      checkOut,
      guests: 1,
      source: ReservationSource.Online,
      totalMillimes: 100_000,
      ...details,
    });

  const refusedBy = (constraint: string) => ({
    driverError: expect.objectContaining({ constraint }) as unknown,
  });

  it('has migrations that match the entities', async () => {
    const { upQueries } = await db.driver.createSchemaBuilder().log();
    expect(upQueries.map(({ query }) => query)).toEqual([]);
  });

  it('refuses overlapping stays in the same room', async () => {
    await book('A', '2030-01-10', '2030-01-13');
    await expect(book('B', '2030-01-12', '2030-01-15')).rejects.toMatchObject(
      refusedBy('reservations_no_overlap'),
    );
  });

  it('lets only one of several simultaneous bookings through', async () => {
    const results = await Promise.allSettled(
      ['A', 'B', 'C', 'D', 'E'].map((n) => book(n, '2030-01-10', '2030-01-13')),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('allows an arrival on a departure day', async () => {
    await book('A', '2030-01-10', '2030-01-13');
    await book('B', '2030-01-13', '2030-01-15');
    await book('C', '2030-01-08', '2030-01-10');
  });

  it('frees the dates when a reservation is cancelled', async () => {
    await book('A', '2030-01-10', '2030-01-13');
    await db.manager.update(
      Reservation,
      { number: `${counter}-A` },
      { status: ReservationStatus.Cancelled },
    );
    await book('B', '2030-01-10', '2030-01-13');
  });

  it('refuses a departure that is not after the arrival', async () => {
    await expect(book('A', '2030-01-10', '2030-01-10')).rejects.toMatchObject(
      refusedBy('reservations_dates_ordered'),
    );
  });

  it('needs a client account, or a name and a phone number', async () => {
    await expect(
      book('A', '2030-01-10', '2030-01-11', {
        userId: null,
        guestName: 'Sans téléphone',
      }),
    ).rejects.toMatchObject(refusedBy('reservations_has_customer'));
    await book('B', '2030-01-10', '2030-01-11', {
      userId: null,
      guestName: 'Passant',
      guestPhone: '+216 20 000 000',
    });
  });

  it('treats emails as the same whatever their letter case', async () => {
    await expect(
      db.manager.insert(User, {
        name: 'Copy',
        email: user.email.toUpperCase(),
      }),
    ).rejects.toMatchObject({ driverError: { code: '23505' } });
  });

  it('allows a room number again only once the room is deleted', async () => {
    const copy = {
      number: room.number,
      typeId: room.typeId,
      capacity: 1,
      pricePerNightMillimes: 1,
    };
    await expect(db.manager.insert(Room, copy)).rejects.toMatchObject(
      refusedBy('rooms_number_unique'),
    );
    await db.manager.softDelete(Room, { id: room.id });
    await db.manager.insert(Room, copy);
  });

  it('seeds an empty database once, with consistent totals', async () => {
    await db.query(
      'TRUNCATE users, room_types, amenities, promotions RESTART IDENTITY CASCADE',
    );
    expect(await seed(db, 'test-password')).toBe(true);
    expect(await seed(db, 'test-password')).toBe(false);

    const users = await db.manager.find(User);
    expect(users.map(({ role }) => role).sort()).toEqual([
      'admin',
      'client',
      'receptionist',
    ]);
    expect(users.map((u) => u.passwordHash)).toEqual([
      undefined,
      undefined,
      undefined,
    ]);

    const reservations = await db.manager.find(Reservation, {
      relations: { nights: true },
    });
    expect(reservations).toHaveLength(4);
    for (const { nights, totalMillimes } of reservations) {
      const sum = nights.reduce((total, n) => total + n.priceMillimes, 0);
      expect(sum).toBe(totalMillimes);
    }

    const [invoice] = await db.manager.find(Invoice, {
      relations: { payments: true },
    });
    expect(invoice.payments[0].amountMillimes).toBe(invoice.totalMillimes);
  });

  // Last: it removes every table.
  it('can be reverted completely', async () => {
    while ((await db.query('SELECT 1 FROM migrations')).length > 0) {
      await db.undoLastMigration();
    }
    const left = await db.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'migrations'`,
    );
    expect(left).toEqual([]);
  });
});
