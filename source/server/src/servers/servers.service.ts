import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Model } from 'mongoose';
import { Server } from './schemas/server.schema';
import { RegisterServerDto } from './dto/register-server.dto';
import { HeartbeatDto } from './dto/heartbeat.dto';
import { ServerDto } from './dto/server.dto';

@Injectable()
export class ServersService {
  private readonly logger = new Logger(ServersService.name);

  constructor(@InjectModel(Server.name) private serverModel: Model<Server>) {}

  async registerServer(dto: RegisterServerDto): Promise<Server> {
    this.logger.log(`Registering server: ${dto.id} (${dto.name})`);

    const existingServer = await this.serverModel.findOne({ id: dto.id });

    if (existingServer) {
      this.logger.log(`Server ${dto.id} already exists, updating...`);
      existingServer.name = dto.name;
      existingServer.host = dto.host;
      existingServer.port = dto.port;
      existingServer.country = dto.country;
      existingServer.location = dto.location;
      existingServer.lastHeartbeat = new Date();
      existingServer.status = 'online';
      return existingServer.save();
    }

    const server = new this.serverModel({
      ...dto,
      status: 'online',
      lastHeartbeat: new Date(),
      registeredAt: new Date(),
      stats: {
        activeConnections: 0,
        totalConnections: 0,
        uptime: 0,
      },
    });

    await server.save();
    this.logger.log(`Server ${dto.id} registered successfully`);
    return server;
  }

  async updateHeartbeat(dto: HeartbeatDto): Promise<void> {
    const server = await this.serverModel.findOne({ id: dto.serverId });

    if (!server) {
      throw new NotFoundException(`Server ${dto.serverId} not found`);
    }

    server.lastHeartbeat = new Date();
    server.status = 'online';
    server.stats = dto.stats;

    await server.save();
    this.logger.debug(`Heartbeat received from ${dto.serverId}`);
  }

  async getActiveServers(): Promise<ServerDto[]> {
    const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);

    const servers = await this.serverModel
      .find({
        status: { $ne: 'maintenance' },
        lastHeartbeat: { $gte: twoMinutesAgo },
      })
      .sort({ country: 1 })
      .exec();

    return servers.map((server) => this.toServerDto(server));
  }

  async getAvailableServers(): Promise<ServerDto[]> {
    return this.getActiveServers();
  }

  async getServerById(id: string): Promise<ServerDto | null> {
    const server = await this.serverModel.findOne({ id });
    return server ? this.toServerDto(server) : null;
  }

  async getOnlineServers(): Promise<ServerDto[]> {
    return this.getActiveServers();
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async markOfflineServers(): Promise<void> {
    const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);

    const result = await this.serverModel.updateMany(
      {
        lastHeartbeat: { $lt: twoMinutesAgo },
        status: 'online',
      },
      {
        $set: { status: 'offline' },
      },
    );

    if (result.modifiedCount > 0) {
      this.logger.warn(
        `Marked ${result.modifiedCount} server(s) as offline due to missed heartbeats`,
      );
    }
  }

  private toServerDto(server: Server): ServerDto {
    return {
      id: server.id,
      name: server.name,
      host: server.host,
      port: server.port,
      country: server.country,
      location: server.location,
      status: server.status,
    };
  }
}
