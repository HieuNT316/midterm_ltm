import * as http from 'http';
import { Logger } from 'pino';
import { SOCKS5Server } from './socks5-server';

export class HealthServer {
  private server: http.Server;

  constructor(
    private port: number,
    private logger: Logger,
    private socks5Server: SOCKS5Server
  ) {
    this.server = http.createServer((req, res) => this.handleRequest(req, res));
  }

  public start(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.server.listen(this.port, () => {
        this.logger.info(`Health check server listening on port ${this.port}`);
        resolve();
      });

      this.server.on('error', (err) => {
        this.logger.error({ err }, 'Health server error');
        reject(err);
      });
    });
  }

  public stop(): Promise<void> {
    return new Promise((resolve) => {
      this.server.close(() => {
        this.logger.info('Health check server stopped');
        resolve();
      });
    });
  }

  private handleRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
    const url = req.url || '/';

    if (url === '/health' || url === '/') {
      this.handleHealth(res);
    } else if (url === '/stats') {
      this.handleStats(res);
    } else {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
    }
  }

  private handleHealth(res: http.ServerResponse): void {
    const stats = this.socks5Server.getStats();
    const response = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      activeConnections: stats.activeConnections,
      totalConnections: stats.totalConnections,
    };

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(response, null, 2));

    this.logger.debug('Health check requested');
  }

  private handleStats(res: http.ServerResponse): void {
    const stats = this.socks5Server.getStats();
    const response = {
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      ...stats,
    };

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(response, null, 2));

    this.logger.debug('Stats requested');
  }
}
