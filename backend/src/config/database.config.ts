import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import { entities } from '../database/entities/index.js';
import { SnakeNamingStrategy } from '../database/snake-naming.strategy.js';

type PostgresOptions = Extract<DataSourceOptions, { type: 'postgres' }>;

/** Shared by the Nest app, the TypeORM CLI, the seed and the tests. */
export function databaseOptions(
  env: NodeJS.ProcessEnv = process.env,
): PostgresOptions {
  const required = (name: string): string => {
    const value = env[name];
    if (!value) {
      throw new Error(`${name} is not set: copy .env.example to .env`);
    }
    return value;
  };

  return {
    type: 'postgres',
    host: required('DB_HOST'),
    port: Number(required('DB_PORT')),
    username: required('DB_USER'),
    password: required('DB_PASSWORD'),
    database: required('DB_NAME'),
    entities,
    migrations: [join(import.meta.dirname, '../database/migrations/*.js')],
    namingStrategy: new SnakeNamingStrategy(),
    // The schema only ever changes through migrations.
    synchronize: false,
  };
}
