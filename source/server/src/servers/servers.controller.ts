import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ServersService } from './servers.service';
import { ServerDto } from './dto/server.dto';
import { RegisterServerDto } from './dto/register-server.dto';
import { HeartbeatDto } from './dto/heartbeat.dto';
import { ProxyAuthGuard } from '../common/guards/proxy-auth.guard';

@Controller('servers')
export class ServersController {
  constructor(private readonly serversService: ServersService) {}

  @Get()
  async getServers(): Promise<ServerDto[]> {
    return this.serversService.getActiveServers();
  }

  @Get('active')
  async getActiveServers(): Promise<ServerDto[]> {
    return this.serversService.getActiveServers();
  }

  @Post('register')
  @UseGuards(ProxyAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async registerServer(
    @Body() dto: RegisterServerDto,
  ): Promise<{ message: string; serverId: string }> {
    const server = await this.serversService.registerServer(dto);
    return {
      message: 'Server registered successfully',
      serverId: server.id,
    };
  }

  @Post('heartbeat')
  @UseGuards(ProxyAuthGuard)
  @HttpCode(HttpStatus.OK)
  async heartbeat(@Body() dto: HeartbeatDto): Promise<{ ok: boolean }> {
    await this.serversService.updateHeartbeat(dto);
    return { ok: true };
  }
}
