import * as net from 'net';
import { Logger } from 'pino';

const SOCKS_VERSION = 0x05;
const AUTH_METHOD_NO_AUTH = 0x00;
const CMD_CONNECT = 0x01;
const ATYP_IPV4 = 0x01;
const ATYP_DOMAIN = 0x03;
const ATYP_IPV6 = 0x04;
const REP_SUCCESS = 0x00;
const REP_GENERAL_FAILURE = 0x01;
const REP_NETWORK_UNREACHABLE = 0x03;
const REP_HOST_UNREACHABLE = 0x04;
const REP_CONNECTION_REFUSED = 0x05;
const REP_COMMAND_NOT_SUPPORTED = 0x07;
const REP_ADDRESS_TYPE_NOT_SUPPORTED = 0x08;

interface ConnectionStats {
  clientAddress: string;
  targetHost: string;
  targetPort: number;
  bytesReceived: number;
  bytesSent: number;
  startTime: Date;
  endTime?: Date;
}

export class SOCKS5Server {
  private server: net.Server;
  private connections: Map<string, ConnectionStats> = new Map();
  private connectionCounter = 0;

  constructor(
    private port: number,
    private logger: Logger
  ) {
    this.server = net.createServer((clientSocket) => this.handleConnection(clientSocket));
  }

  public start(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.server.listen(this.port, () => {
        this.logger.info(`SOCKS5 proxy server listening on port ${this.port}`);
        resolve();
      });

      this.server.on('error', (err) => {
        this.logger.error({ err }, 'Server error');
        reject(err);
      });
    });
  }

  public stop(): Promise<void> {
    return new Promise((resolve) => {
      this.server.close(() => {
        this.logger.info('SOCKS5 proxy server stopped');
        resolve();
      });
    });
  }

  public getStats(): {
    totalConnections: number;
    activeConnections: number;
    connections: ConnectionStats[];
  } {
    return {
      totalConnections: this.connectionCounter,
      activeConnections: this.connections.size,
      connections: Array.from(this.connections.values()),
    };
  }

  private handleConnection(clientSocket: net.Socket): void {
    const connectionId = `conn-${++this.connectionCounter}`;
    const clientAddress = `${clientSocket.remoteAddress}:${clientSocket.remotePort}`;

    this.logger.info({ connectionId, clientAddress }, 'New connection');

    clientSocket.once('data', (data) => {
      this.handleGreeting(clientSocket, data, connectionId, clientAddress);
    });

    clientSocket.on('error', (err) => {
      this.logger.error({ connectionId, err }, 'Client socket error');
      clientSocket.destroy();
      this.connections.delete(connectionId);
    });

    clientSocket.on('close', () => {
      const stats = this.connections.get(connectionId);
      if (stats) {
        stats.endTime = new Date();
        const duration = stats.endTime.getTime() - stats.startTime.getTime();
        this.logger.info(
          {
            connectionId,
            duration,
            bytesReceived: stats.bytesReceived,
            bytesSent: stats.bytesSent,
          },
          'Connection closed'
        );
        this.connections.delete(connectionId);
      }
    });
  }

  private handleGreeting(
    clientSocket: net.Socket,
    data: Buffer,
    connectionId: string,
    clientAddress: string
  ): void {
    if (data.length < 2 || data[0] !== SOCKS_VERSION) {
      this.logger.warn({ connectionId }, 'Invalid SOCKS version');
      clientSocket.destroy();
      return;
    }

    const nmethods = data[1];
    if (data.length < 2 + nmethods) {
      this.logger.warn({ connectionId }, 'Invalid greeting');
      clientSocket.destroy();
      return;
    }

    const methods = data.slice(2, 2 + nmethods);
    const noAuthSupported = methods.includes(AUTH_METHOD_NO_AUTH);

    if (!noAuthSupported) {
      this.logger.warn({ connectionId }, 'No acceptable auth methods');
      clientSocket.write(Buffer.from([SOCKS_VERSION, 0xff]));
      clientSocket.destroy();
      return;
    }

    clientSocket.write(Buffer.from([SOCKS_VERSION, AUTH_METHOD_NO_AUTH]), () => {
      clientSocket.once('data', (requestData) => {
        this.handleRequest(clientSocket, requestData, connectionId, clientAddress);
      });
    });
  }

  private handleRequest(
    clientSocket: net.Socket,
    data: Buffer,
    connectionId: string,
    clientAddress: string
  ): void {
    if (data.length < 4 || data[0] !== SOCKS_VERSION) {
      this.sendReply(clientSocket, REP_GENERAL_FAILURE);
      clientSocket.destroy();
      return;
    }

    const cmd = data[1];
    const atyp = data[3];

    if (cmd !== CMD_CONNECT) {
      this.logger.warn({ connectionId, cmd }, 'Command not supported');
      this.sendReply(clientSocket, REP_COMMAND_NOT_SUPPORTED);
      clientSocket.destroy();
      return;
    }

    let targetHost: string;
    let targetPort: number;

    try {
      if (atyp === ATYP_IPV4) {
        if (data.length < 10) {
          throw new Error('Invalid IPv4 address');
        }
        targetHost = `${data[4]}.${data[5]}.${data[6]}.${data[7]}`;
        targetPort = data.readUInt16BE(8);
      } else if (atyp === ATYP_DOMAIN) {
        if (data.length < 5) {
          throw new Error('Invalid domain');
        }
        const domainLength = data[4];
        if (data.length < 5 + domainLength + 2) {
          throw new Error('Invalid domain length');
        }
        targetHost = data.slice(5, 5 + domainLength).toString('utf8');
        targetPort = data.readUInt16BE(5 + domainLength);
      } else if (atyp === ATYP_IPV6) {
        if (data.length < 22) {
          throw new Error('Invalid IPv6 address');
        }
        const ipv6Parts: string[] = [];
        for (let i = 0; i < 16; i += 2) {
          ipv6Parts.push(data.readUInt16BE(4 + i).toString(16));
        }
        targetHost = ipv6Parts.join(':');
        targetPort = data.readUInt16BE(20);
      } else {
        this.logger.warn({ connectionId, atyp }, 'Address type not supported');
        this.sendReply(clientSocket, REP_ADDRESS_TYPE_NOT_SUPPORTED);
        clientSocket.destroy();
        return;
      }
    } catch (err) {
      this.logger.error({ connectionId, err }, 'Failed to parse request');
      this.sendReply(clientSocket, REP_GENERAL_FAILURE);
      clientSocket.destroy();
      return;
    }

    this.logger.info({ connectionId, targetHost, targetPort }, 'Connecting to target');

    this.connectToTarget(clientSocket, targetHost, targetPort, connectionId, clientAddress);
  }

  private connectToTarget(
    clientSocket: net.Socket,
    targetHost: string,
    targetPort: number,
    connectionId: string,
    clientAddress: string
  ): void {
    const targetSocket = net.connect(targetPort, targetHost);
    const stats: ConnectionStats = {
      clientAddress,
      targetHost,
      targetPort,
      bytesReceived: 0,
      bytesSent: 0,
      startTime: new Date(),
    };

    this.connections.set(connectionId, stats);

    targetSocket.on('connect', () => {
      this.logger.info({ connectionId }, 'Connected to target');
      this.sendReply(clientSocket, REP_SUCCESS, targetSocket.localAddress);

      clientSocket.pipe(targetSocket);
      targetSocket.pipe(clientSocket);

      clientSocket.on('data', (chunk) => {
        stats.bytesSent += chunk.length;
      });

      targetSocket.on('data', (chunk) => {
        stats.bytesReceived += chunk.length;
      });
    });

    targetSocket.on('error', (err) => {
      this.logger.error({ connectionId, err }, 'Target connection error');

      if (!clientSocket.destroyed) {
        if ((err as NodeJS.ErrnoException).code === 'ENOTFOUND') {
          this.sendReply(clientSocket, REP_HOST_UNREACHABLE);
        } else if ((err as NodeJS.ErrnoException).code === 'ECONNREFUSED') {
          this.sendReply(clientSocket, REP_CONNECTION_REFUSED);
        } else if ((err as NodeJS.ErrnoException).code === 'ENETUNREACH') {
          this.sendReply(clientSocket, REP_NETWORK_UNREACHABLE);
        } else {
          this.sendReply(clientSocket, REP_GENERAL_FAILURE);
        }
      }

      clientSocket.destroy();
      targetSocket.destroy();
      this.connections.delete(connectionId);
    });

    targetSocket.on('close', () => {
      clientSocket.destroy();
    });

    clientSocket.on('close', () => {
      targetSocket.destroy();
    });
  }

  private sendReply(socket: net.Socket, rep: number, bindAddress?: string): void {
    const reply = Buffer.alloc(10);
    reply[0] = SOCKS_VERSION;
    reply[1] = rep;
    reply[2] = 0x00;
    reply[3] = ATYP_IPV4;

    if (bindAddress && rep === REP_SUCCESS) {
      const parts = bindAddress.split('.');
      if (parts.length === 4) {
        reply[4] = parseInt(parts[0], 10);
        reply[5] = parseInt(parts[1], 10);
        reply[6] = parseInt(parts[2], 10);
        reply[7] = parseInt(parts[3], 10);
      }
    }

    reply.writeUInt16BE(0, 8);

    socket.write(reply);
  }
}
