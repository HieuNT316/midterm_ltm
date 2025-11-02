import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ServerStatus = 'online' | 'offline' | 'maintenance';

export interface ServerStats {
  activeConnections: number;
  totalConnections: number;
  uptime: number;
  memoryUsage?: {
    rss: number;
    heapTotal: number;
    heapUsed: number;
    external: number;
  };
}

export type ServerDocument = HydratedDocument<Server>;

@Schema({ timestamps: true })
export class Server {
  @Prop({ required: true, unique: true, index: true })
  id: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  host: string;

  @Prop({ required: true, default: 1080 })
  port: number;

  @Prop({ required: true })
  country: string;

  @Prop({ required: true })
  location: string;

  @Prop({
    required: true,
    enum: ['online', 'offline', 'maintenance'],
    default: 'offline',
    index: true,
  })
  status: ServerStatus;

  @Prop({ required: true, type: Date, index: true })
  lastHeartbeat: Date;

  @Prop({ type: Date })
  registeredAt: Date;

  @Prop({
    type: Object,
    default: {
      activeConnections: 0,
      totalConnections: 0,
      uptime: 0,
    },
  })
  stats: ServerStats;
}

export const ServerSchema = SchemaFactory.createForClass(Server);

ServerSchema.index({ status: 1, lastHeartbeat: -1 });
