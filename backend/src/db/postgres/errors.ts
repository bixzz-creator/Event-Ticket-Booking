export class PostgresNotImplementedError extends Error {
  readonly feature: string;

  constructor(feature: string) {
    super(`PostgreSQL ${feature} is not implemented`);
    this.name = 'PostgresNotImplementedError';
    this.feature = feature;
  }
}
