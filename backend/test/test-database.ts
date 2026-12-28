import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { DataSource, type MigrationInterface } from 'typeorm';
import { databaseOptions } from '../src/config/database.config.js';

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

/** A migrated database of its own for one test file: development data is untouched. */
export async function createTestDatabase() {
  const name = `g_hotel_test_${randomBytes(6).toString('hex')}`;
  const admin = await new DataSource({
    ...databaseOptions(),
    entities: [],
    migrations: [],
  }).initialize();
  await admin.query(`CREATE DATABASE ${name}`);
  const db = new DataSource({
    ...databaseOptions(),
    database: name,
    migrations: await loadMigrations(),
  });

  const drop = async () => {
    if (db.isInitialized) await db.destroy();
    await admin.query(`DROP DATABASE IF EXISTS ${name}`);
    await admin.destroy();
  };
  try {
    await db.initialize();
    await db.runMigrations();
  } catch (error) {
    await drop();
    throw error;
  }
  return { name, db, drop };
}
