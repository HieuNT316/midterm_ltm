import axios from 'axios';
import type { Server } from '~types';

const API_URL = process.env.PLASMO_PUBLIC_API_URL || 'http://localhost:3000/api';

const axiosInstance = axios.create({
  baseURL: API_URL,
  timeout: 10000,
});

export const api = {
  async getServers(): Promise<Server[]> {
    try {
      const response = await axiosInstance.get<Server[]>('/servers');
      return response.data;
    } catch (error) {
      console.error('Failed to fetch servers:', error);
      throw new Error('Could not load server list. Please check backend connection.');
    }
  },

  async getActiveServers(): Promise<Server[]> {
    try {
      const response = await axiosInstance.get<Server[]>('/servers/active');
      return response.data;
    } catch (error) {
      console.error('Failed to fetch active servers:', error);
      return this.getServers();
    }
  },

  async getCurrentIP(): Promise<string> {
    try {
      const response = await axios.get<{ ip: string }>('https://api.ipify.org?format=json');
      return response.data.ip;
    } catch (error) {
      console.error('Failed to fetch current IP:', error);
      return 'Unavailable';
    }
  },
};
