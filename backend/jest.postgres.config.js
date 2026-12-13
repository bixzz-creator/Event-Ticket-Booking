/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests/postgres'],
  testMatch: ['**/*.test.ts'],
  clearMocks: true,
  // All Postgres suites share isolated eventhub_test — run serially to avoid schema races.
  maxWorkers: 1,
  // Postgres/Neon network + concurrent booking cases need a wider budget than SQLite memory tests.
  testTimeout: 60000,
  // Always end the shared eventhub_test pool so the worker can exit without --forceExit.
  setupFilesAfterEnv: ['<rootDir>/tests/postgres/setupAfterEnv.ts'],
  // Fail fast if another agent/process already holds the eventhub_test lock.
  globalSetup: '<rootDir>/tests/postgres/globalSetup.cjs',
  globalTeardown: '<rootDir>/tests/postgres/globalTeardown.cjs',
};
