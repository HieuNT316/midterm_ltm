import axios, { AxiosInstance } from 'axios';
import { Logger } from 'pino';
import { SOCKS5Server } from './socks5-server';

interface ServerConfig {
  id: string;
  name: string;
  host: string;
  port: number;
  country: string;
  location: string;
}

interface HeartbeatPayload {
  serverId: string;
  stats: {
    activeConnections: number;
    totalConnections: number;
    uptime: number;
    memoryUsage?: NodeJS.MemoryUsage;
  };
}

export class HeartbeatService {
  private axiosInstance: AxiosInstance;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private registered = false;

  constructor(
    private centralApiUrl: string,
    private proxyApiKey: string,
    private serverConfig: ServerConfig,
    private socks5Server: SOCKS5Server,
    private logger: Logger
  ) {
    this.axiosInstance = axios.create({
      baseURL: this.centralApiUrl,
      headers: {
        'x-proxy-api-key': this.proxyApiKey,
        'Content-Type': 'application/json',
      },
      timeout: 10000,
    });
  }

  public async start(): Promise<void> {
    try {
      await this.register();
      this.startHeartbeat();
      this.logger.info('Heartbeat service started successfully');
    } catch (error) {
      this.logger.error({ error }, 'Failed to start heartbeat service');
      throw error;
    }
  }

  public stop(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
      this.logger.info('Heartbeat service stopped');
    }
  }

  private async register(): Promise<void> {
    try {
      this.logger.info(`Registering with central API: ${this.serverConfig.id}`);

      const response = await this.axiosInstance.post('/servers/register', {
        id: this.serverConfig.id,
        name: this.serverConfig.name,
        host: this.serverConfig.host,
        port: this.serverConfig.port,
        country: this.serverConfig.country,
        location: this.serverConfig.location,
      });

      this.registered = true;
      this.logger.info({ response: response.data }, 'Successfully registered with central API');
    } catch (error) {
      if (axios.isAxiosError(error)) {
        this.logger.error(
          {
            status: error.response?.status,
            data: error.response?.data,
            message: error.message,
          },
          'Failed to register with central API'
        );
      } else {
        this.logger.error({ error }, 'Failed to register with central API');
      }
      throw error;
    }
  }

  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(async () => {
      await this.sendHeartbeat();
    }, 30000);

    this.logger.info('Heartbeat interval started (every 30 seconds)');
  }

  private async sendHeartbeat(): Promise<void> {
    if (!this.registered) {
      this.logger.warn('Not registered yet, skipping heartbeat');
      return;
    }

    try {
      const stats = this.socks5Server.getStats();
      const payload: HeartbeatPayload = {
        serverId: this.serverConfig.id,
        stats: {
          activeConnections: stats.activeConnections,
          totalConnections: stats.totalConnections,
          uptime: process.uptime(),
          memoryUsage: process.memoryUsage(),
        },
      };

      await this.axiosInstance.post('/servers/heartbeat', payload);

      this.logger.debug(
        {
          serverId: this.serverConfig.id,
          activeConnections: stats.activeConnections,
          totalConnections: stats.totalConnections,
        },
        'Heartbeat sent successfully'
      );
    } catch (error) {
      if (axios.isAxiosError(error)) {
        this.logger.error(
          {
            status: error.response?.status,
            data: error.response?.data,
            message: error.message,
          },
          'Failed to send heartbeat'
        );
      } else {
        this.logger.error({ error }, 'Failed to send heartbeat');
      }
    }
  }
}
