import dataSource from './data-source.js';
import { seed } from './seed.js';

const password = process.env.SEED_PASSWORD;
if (process.env.NODE_ENV === 'production') {
  throw new Error('The seed creates test accounts: never run it in production');
}
if (!password) {
  throw new Error('SEED_PASSWORD is not set: copy .env.example to .env');
}

await dataSource.initialize();
try {
  const created = await seed(dataSource, password);
  console.log(
    created
      ? 'Test data created.'
      : 'The database already has users: nothing changed.',
  );
} finally {
  await dataSource.destroy();
}
