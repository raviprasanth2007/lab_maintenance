import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { disconnectPrisma } from './config/prisma';
import { ensureUploadDir } from './middleware/upload';

ensureUploadDir();
const app = createApp();

const server = app.listen(env.API_PORT, () => {
  logger.info(`LabSphere API listening on port ${env.API_PORT}`, { env: env.NODE_ENV });
});

async function shutdown(signal: string) {
  logger.info(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await disconnectPrisma();
    process.exit(0);
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
