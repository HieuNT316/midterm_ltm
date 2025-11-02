import 'dotenv/config';
import pino from 'pino';
import { SOCKS5Server } from './socks5-server';
import { HealthServer } from './health-server';
import { HeartbeatService } from './heartbeat-service';

const SOCKS5_PORT = parseInt(process.env.SOCKS5_PORT || '1080', 10);
const HEALTH_PORT = parseInt(process.env.HEALTH_PORT || '8080', 10);
const LOG_LEVEL = process.env.LOG_LEVEL || 'info';

const CENTRAL_API_URL = process.env.CENTRAL_API_URL || 'http://localhost:3000/api';
const PROXY_API_KEY = process.env.PROXY_API_KEY || '';

const SERVER_CONFIG = {
  id: process.env.SERVER_ID || 'unknown-server',
  name: process.env.SERVER_NAME || 'Unknown Server',
  host: process.env.SERVER_HOST || '0.0.0.0',
  port: parseInt(process.env.SERVER_PORT || '1080', 10),
  country: process.env.SERVER_COUNTRY || 'Unknown',
  location: process.env.SERVER_LOCATION || 'Unknown',
};

const logger = pino({
  level: LOG_LEVEL,
  transport: {
    target: 'pino-pretty',
    options: {
      colorize: true,
      translateTime: 'HH:MM:ss',
      ignore: 'pid,hostname',
    },
  },
});

async function main(): Promise<void> {
  logger.info('Starting MistVPN Proxy Server');
  logger.info(`Server ID: ${SERVER_CONFIG.id}`);
  logger.info(`Server Name: ${SERVER_CONFIG.name}`);
  logger.info(`Location: ${SERVER_CONFIG.location}`);
  logger.info(`SOCKS5 Port: ${SOCKS5_PORT}`);
  logger.info(`Health Port: ${HEALTH_PORT}`);
  logger.info(`Central API: ${CENTRAL_API_URL}`);

  if (!PROXY_API_KEY) {
    logger.error('PROXY_API_KEY is not set in environment variables');
    process.exit(1);
  }

  const socks5Server = new SOCKS5Server(SOCKS5_PORT, logger);
  const healthServer = new HealthServer(HEALTH_PORT, logger, socks5Server);
  const heartbeatService = new HeartbeatService(
    CENTRAL_API_URL,
    PROXY_API_KEY,
    SERVER_CONFIG,
    socks5Server,
    logger
  );

  try {
    await socks5Server.start();
    await healthServer.start();

    logger.info('Registering with central backend and starting heartbeat...');
    await heartbeatService.start();

    logger.info('All services started successfully');
    logger.warn('DEMO MODE: No authentication enabled - anyone can connect!');
  } catch (err) {
    logger.error({ err }, 'Failed to start services');
    process.exit(1);
  }

  const shutdown = async (): Promise<void> => {
    logger.info('Shutting down...');
    heartbeatService.stop();
    await healthServer.stop();
    await socks5Server.stop();
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  logger.error({ err }, 'Unhandled error');
  process.exit(1);
});
