import { IsString, IsNotEmpty, IsObject } from 'class-validator';

export class HeartbeatDto {
  @IsString()
  @IsNotEmpty()
  serverId: string;

  @IsObject()
  @IsNotEmpty()
  stats: {
    activeConnections: number;
    totalConnections: number;
    uptime: number;
    memoryUsage?: {
      rss: number;
      heapTotal: number;
      heapUsed: number;
      external: number;
    };
  };
}
