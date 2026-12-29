import { QueryFailedError } from 'typeorm';

export const UNIQUE_VIOLATION = '23505';
export const FOREIGN_KEY_VIOLATION = '23503';
export const EXCLUSION_VIOLATION = '23P01';

/** PostgreSQL's error code, and the table concerned, when the database refused a query. */
export function databaseRefusal(error: unknown): {
  code?: string;
  table?: string;
} {
  if (!(error instanceof QueryFailedError)) return {};
  const { code, table } = error.driverError as {
    code?: string;
    table?: string;
  };
  return { code, table };
}
