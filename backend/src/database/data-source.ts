import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { databaseOptions } from '../config/database.config.js';

// Used outside Nest (TypeORM CLI, seed), so .env is loaded here.
if (existsSync('.env')) process.loadEnvFile('.env');

export default new DataSource(databaseOptions());
