import dotenv from 'dotenv';
import { app } from './app';
import { closeDatabase, getDatabase } from './db/database';

dotenv.config();

const PORT = Number(process.env.PORT) || 3001;

getDatabase();

const server = app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});

function shutdown() {
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
