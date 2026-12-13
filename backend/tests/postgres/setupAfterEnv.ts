import { afterAll } from '@jest/globals';
import { closeTestPool } from './pgTestEnv';

afterAll(async () => {
  await closeTestPool();
});
