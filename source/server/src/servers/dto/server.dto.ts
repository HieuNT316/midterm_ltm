export interface ServerDto {
  id: string;
  name: string;
  host: string;
  port: number;
  country: string;
  location: string;
  status: 'online' | 'offline' | 'maintenance';
}
