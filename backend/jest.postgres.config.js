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
};
