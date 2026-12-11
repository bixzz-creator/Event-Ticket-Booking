import { createConfiguredApp } from './bootstrap';
import { loadEnv } from './config/loadEnv';

loadEnv();

const PORT = Number(process.env.PORT) || 3001;

async function main(): Promise<void> {
  const { app, driver, shutdown } = await createConfiguredApp();

  // Bind 0.0.0.0 so Render (and other PaaS hosts) can reach the process on $PORT.
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on port ${PORT} (database driver: ${driver})`);
  });

  let shuttingDown = false;

  const handleShutdown = (signal: string) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down gracefully...`);

    server.close(() => {
      void shutdown()
        .catch((error) => {
          console.error('Error while closing database connections:', error);
        })
        .finally(() => {
          process.exit(0);
        });
    });
  };

  process.on('SIGINT', () => handleShutdown('SIGINT'));
  process.on('SIGTERM', () => handleShutdown('SIGTERM'));
}

void main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
