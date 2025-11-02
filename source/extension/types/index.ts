export interface Server {
  id: string;
  name: string;
  country: string;
  host: string;
  port: number;
  location: string;
  status: 'online' | 'offline' | 'maintenance';
}

export interface ConnectionState {
  isConnected: boolean;
  currentServer: Server | null;
  currentIP: string | null;
}
