import http from 'http';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { initCache } from './config/redis.js';
import { verifyMailConnection } from './config/mail.js';
import { logger } from './config/logger.js';
import { createApp } from './app.js';
import { initSockets } from './sockets/index.js';
import { ensureBootstrapData } from './services/bootstrap.service.js';
import { activateDueScheduledBroadcasts } from './controllers/broadcast.controller.js';

let server;

async function startServer() {
  try {
    await connectDatabase();
    await ensureBootstrapData();
    await initCache();
    verifyMailConnection().catch(() => {});

    const app = createApp();
    server = http.createServer(app);
    initSockets(server);

    server.listen(env.PORT, () => {
      logger.info(`NOW 9 API server running`, {
        port: env.PORT,
        env: env.NODE_ENV,
        apiVersion: env.API_VERSION
      });
    });

    // Auto-start scheduled live broadcasts on time without manual intervention
    setInterval(() => {
      activateDueScheduledBroadcasts().catch(() => {});
    }, 15000).unref();
  } catch (err) {
    logger.error('Failed to start server', { error: err.message });
    process.exit(1);
  }
}

async function shutdown(signal) {
  logger.info(`Received ${signal}. Starting graceful shutdown...`);
  if (server) {
    server.close(async () => {
      await disconnectDatabase();
      logger.info('Graceful shutdown complete');
      process.exit(0);
    });
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10000).unref();
  } else {
    await disconnectDatabase();
    process.exit(0);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection', {
    reason: reason instanceof Error ? reason.message : String(reason)
  });
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception', { error: err.message });
  shutdown('uncaughtException');
});

startServer();
