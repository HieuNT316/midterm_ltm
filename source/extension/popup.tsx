import { useEffect, useState } from 'react';
import { ConfigProvider, Button, Select, Typography, Space, Badge, Spin, Alert, Flex } from 'antd';
import {
  ThunderboltOutlined,
  GlobalOutlined,
  EnvironmentOutlined,
  CheckCircleFilled,
  CloseCircleFilled,
  PoweroffOutlined,
  LoadingOutlined,
  ClockCircleOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
} from '@ant-design/icons';
import * as CountryFlags from 'country-flag-icons/react/3x2';
import { api } from '~services/api';
import type { Server } from '~types';
import { mistVPNTheme } from '~theme.config';
import '~style.css';

const { Title, Text } = Typography;

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

const countryNameToCode: Record<string, string> = {
  Singapore: 'SG',
  Japan: 'JP',
  'United States': 'US',
  USA: 'US',
  'United Kingdom': 'GB',
  UK: 'GB',
  Germany: 'DE',
  France: 'FR',
  Australia: 'AU',
  Canada: 'CA',
  Netherlands: 'NL',
  'Hong Kong': 'HK',
  'South Korea': 'KR',
  India: 'IN',
  Brazil: 'BR',
  Italy: 'IT',
  Spain: 'ES',
  Sweden: 'SE',
  Switzerland: 'CH',
  Poland: 'PL',
  Norway: 'NO',
  Denmark: 'DK',
  Finland: 'FI',
  Belgium: 'BE',
  Austria: 'AT',
  Ireland: 'IE',
  Portugal: 'PT',
  'Czech Republic': 'CZ',
  Romania: 'RO',
  Hungary: 'HU',
  Greece: 'GR',
  Turkey: 'TR',
  Israel: 'IL',
  'South Africa': 'ZA',
  Mexico: 'MX',
  Argentina: 'AR',
  Chile: 'CL',
  Colombia: 'CO',
  'New Zealand': 'NZ',
  Thailand: 'TH',
  Vietnam: 'VN',
  Malaysia: 'MY',
  Indonesia: 'ID',
  Philippines: 'PH',
  Taiwan: 'TW',
  'United Arab Emirates': 'AE',
  UAE: 'AE',
  'Saudi Arabia': 'SA',
  Egypt: 'EG',
  Ukraine: 'UA',
  Russia: 'RU',
};

function getCountryCode(countryName: string): string {
  return countryNameToCode[countryName] || 'XX';
}

interface FlagIconProps {
  countryCode: string;
  size?: number;
  style?: React.CSSProperties;
}

function FlagIcon({ countryCode, size = 20, style }: FlagIconProps): JSX.Element {
  const flags = CountryFlags as unknown as Record<
    string,
    React.ComponentType<{ style?: React.CSSProperties }>
  >;
  const FlagComponent = flags[countryCode];

  if (!FlagComponent) {
    return <GlobalOutlined style={{ fontSize: size, ...style }} />;
  }

  return (
    <FlagComponent
      style={{
        width: size,
        height: size * 0.75,
        borderRadius: 2,
        boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
        display: 'block',
        verticalAlign: 'middle',
        ...style,
      }}
    />
  );
}

enum ConnectionState {
  DISCONNECTED = 'disconnected',
  CONNECTING = 'connecting',
  CONNECTED = 'connected',
  DISCONNECTING = 'disconnecting',
}

function IndexPopup(): JSX.Element {
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    ConnectionState.DISCONNECTED
  );
  const [currentServer, setCurrentServer] = useState<Server | null>(null);
  const [currentIP, setCurrentIP] = useState<string>('Loading...');
  const [isLoadingIP, setIsLoadingIP] = useState<boolean>(false);
  const [ipLocation, setIpLocation] = useState<{
    country: string;
    countryCode: string;
  } | null>(null);
  const [servers, setServers] = useState<Server[]>([]);
  const [selectedServerId, setSelectedServerId] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [connectionStartTime, setConnectionStartTime] = useState<number | null>(null);
  const [elapsedTime, setElapsedTime] = useState<string>('00:00:00');
  const [trafficStats, setTrafficStats] = useState<{
    upload: number;
    download: number;
  } | null>(null);

  useEffect(() => {
    loadInitialData();

    const refreshInterval = setInterval(async () => {
      try {
        const fetchedServers = await api.getActiveServers();
        setServers(fetchedServers);
      } catch (err) {
        console.error('Failed to refresh servers:', err);
      }
    }, 30000);

    return () => clearInterval(refreshInterval);
  }, []);

  useEffect(() => {
    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ): void => {
      if (areaName === 'local') {
        if (changes.connectionState) {
          const newState = changes.connectionState.newValue as ConnectionState | undefined;
          if (newState === ConnectionState.DISCONNECTED) {
            setConnectionState(ConnectionState.DISCONNECTED);
            setConnectionStartTime(null);
            setElapsedTime('00:00:00');
            setCurrentServer(null);
          }
        }

        if (changes.connectionStartTime) {
          const newStartTime = changes.connectionStartTime.newValue as number | undefined;
          if (newStartTime) {
            setConnectionStartTime(newStartTime);
          }
        }
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);

    return () => {
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  useEffect(() => {
    if (connectionState === ConnectionState.CONNECTED && connectionStartTime) {
      const interval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - connectionStartTime) / 1000);
        const hours = Math.floor(elapsed / 3600)
          .toString()
          .padStart(2, '0');
        const minutes = Math.floor((elapsed % 3600) / 60)
          .toString()
          .padStart(2, '0');
        const seconds = (elapsed % 60).toString().padStart(2, '0');
        setElapsedTime(`${hours}:${minutes}:${seconds}`);
      }, 1000);

      return () => clearInterval(interval);
    } else {
      setElapsedTime('00:00:00');
    }
  }, [connectionState, connectionStartTime]);

  useEffect(() => {
    const loadTrafficStats = async (): Promise<void> => {
      try {
        const data = await chrome.storage.local.get(['trafficStats']);
        if (data.trafficStats) {
          setTrafficStats(data.trafficStats);
        }
      } catch (error) {
        console.error('Failed to load traffic stats:', error);
      }
    };

    if (connectionState === ConnectionState.CONNECTED) {
      loadTrafficStats();
      const interval = setInterval(loadTrafficStats, 1000);
      return () => clearInterval(interval);
    } else {
      setTrafficStats(null);
    }
  }, [connectionState]);

  const loadInitialData = async (): Promise<void> => {
    try {
      setIsLoading(true);

      const storageData = await chrome.storage.local.get([
        'connectionStartTime',
        'connectionState',
        'currentServer',
      ]);

      if (
        storageData.connectionState === ConnectionState.CONNECTED &&
        storageData.connectionStartTime
      ) {
        const elapsed = Date.now() - (storageData.connectionStartTime as number);
        const maxReasonableTime = 24 * 60 * 60 * 1000;

        if (elapsed < maxReasonableTime) {
          setConnectionState(ConnectionState.CONNECTED);
          setConnectionStartTime(storageData.connectionStartTime as number);
          setCurrentServer(storageData.currentServer as Server);

          const totalSeconds = Math.floor(elapsed / 1000);
          const hours = Math.floor(totalSeconds / 3600)
            .toString()
            .padStart(2, '0');
          const minutes = Math.floor((totalSeconds % 3600) / 60)
            .toString()
            .padStart(2, '0');
          const seconds = (totalSeconds % 60).toString().padStart(2, '0');
          setElapsedTime(`${hours}:${minutes}:${seconds}`);

          if (storageData.currentServer) {
            setSelectedServerId((storageData.currentServer as Server).id);
          }
        } else {
          try {
            await chrome.storage.local.remove([
              'connectionStartTime',
              'connectionState',
              'currentServer',
            ]);
          } catch (error) {
            console.error('Failed to clear stale connection state:', error);
          }
          setConnectionState(ConnectionState.DISCONNECTED);
        }
      }

      const [fetchedServers, ip, connectionStateFromBg] = await Promise.all([
        api.getActiveServers(),
        api.getCurrentIP(),
        getConnectionState(),
      ]);

      setServers(fetchedServers);
      setCurrentIP(ip);

      if (
        storageData.connectionState !== ConnectionState.CONNECTED &&
        !connectionStateFromBg.isConnected
      ) {
        const location = await detectIPLocation(ip);
        if (location) {
          setIpLocation(location);
        }
      }

      if (!storageData.connectionState && connectionStateFromBg.isConnected) {
        setConnectionState(ConnectionState.CONNECTED);
        setCurrentServer(connectionStateFromBg.currentServer);
        const fallbackStartTime = Date.now();
        setConnectionStartTime(fallbackStartTime);

        try {
          await chrome.storage.local.set({
            connectionStartTime: fallbackStartTime,
            connectionState: ConnectionState.CONNECTED,
            currentServer: connectionStateFromBg.currentServer,
          });
        } catch (error) {
          console.error('Failed to save fallback connection state to storage:', error);
        }

        if (connectionStateFromBg.currentServer) {
          setSelectedServerId(connectionStateFromBg.currentServer.id);
        }
      } else if (!storageData.connectionState && !connectionStateFromBg.isConnected) {
        setConnectionState(ConnectionState.DISCONNECTED);
        if (fetchedServers.length > 0) {
          setSelectedServerId(fetchedServers[0].id);
        }
      } else if (fetchedServers.length > 0 && !selectedServerId) {
        setSelectedServerId(fetchedServers[0].id);
      }
    } catch (err) {
      setError('Failed to load data. Please check your connection.');
      console.error('Load error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const detectIPLocation = async (
    ip: string
  ): Promise<{
    country: string;
    countryCode: string;
  } | null> => {
    try {
      const response = await fetch(`http://ip-api.com/json/${ip}`);
      const data = await response.json();

      if (data.status === 'success' && data.country && data.countryCode) {
        return {
          country: data.country,
          countryCode: data.countryCode,
        };
      }
      return null;
    } catch (error) {
      console.error('Failed to detect IP location:', error);
      return null;
    }
  };

  const getConnectionState = async (): Promise<{
    isConnected: boolean;
    currentServer: Server | null;
    connectionStartTime?: number;
  }> => {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'GET_CONNECTION_STATE' }, (response) => {
        if (response?.success) {
          resolve(response.state);
        } else {
          resolve({ isConnected: false, currentServer: null });
        }
      });
    });
  };

  const handleLocationChange = async (serverId: string): Promise<void> => {
    setSelectedServerId(serverId);

    if (
      connectionState === ConnectionState.CONNECTING ||
      connectionState === ConnectionState.DISCONNECTING
    ) {
      return;
    }

    if (connectionState === ConnectionState.CONNECTED) {
      await handleDisconnect();
    }

    const server = servers.find((s) => s.id === serverId);
    if (server) {
      await handleConnect(server);
    }
  };

  const handleToggleConnection = async (): Promise<void> => {
    if (connectionState === ConnectionState.CONNECTED) {
      await handleDisconnect();
    } else if (connectionState === ConnectionState.DISCONNECTED) {
      const server = servers.find((s) => s.id === selectedServerId);
      if (server) {
        await handleConnect(server);
      }
    }
  };

  const handleConnect = async (server?: Server): Promise<void> => {
    const targetServer = server || servers.find((s) => s.id === selectedServerId);
    if (!targetServer) {
      setError('Please select a server');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ type: 'CONNECT_PROXY', server: targetServer }, (response) => {
          if (response?.success) {
            resolve(response);
          } else {
            reject(new Error(response?.error || 'Connection failed'));
          }
        });
      });

      setConnectionState(ConnectionState.CONNECTING);
      setCurrentServer(targetServer);

      setTrafficStats({ upload: 0, download: 0 });
      await chrome.storage.local.set({ trafficStats: { upload: 0, download: 0 } });

      setIsLoadingIP(true);
      setTimeout(async () => {
        try {
          const newIP = await api.getCurrentIP();
          setCurrentIP(newIP);
          setIsLoadingIP(false);

          const startTime = Date.now();
          setConnectionState(ConnectionState.CONNECTED);
          setConnectionStartTime(startTime);
          setIpLocation(null);

          try {
            await chrome.storage.local.set({
              connectionStartTime: startTime,
              connectionState: ConnectionState.CONNECTED,
              currentServer: targetServer,
            });
          } catch (error) {
            console.error('Failed to save connection state to storage:', error);
          }
        } catch (err) {
          console.error('Failed to fetch IP after connection:', err);
          setConnectionState(ConnectionState.DISCONNECTED);
          setCurrentServer(null);
          setError('Connected but failed to verify IP address');
          setIsLoadingIP(false);
        }
      }, 2000);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to connect';
      setError(errorMessage);
      setConnectionState(ConnectionState.DISCONNECTED);
      console.error('Connect error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDisconnect = async (): Promise<void> => {
    setIsLoading(true);
    setError(null);
    setConnectionState(ConnectionState.DISCONNECTING);

    try {
      await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ type: 'DISCONNECT_PROXY' }, (response) => {
          if (response?.success) {
            resolve(response);
          } else {
            reject(new Error(response?.error || 'Disconnect failed'));
          }
        });
      });

      setConnectionState(ConnectionState.DISCONNECTED);
      setCurrentServer(null);
      setConnectionStartTime(null);
      setElapsedTime('00:00:00');
      setTrafficStats(null);

      try {
        await chrome.storage.local.remove([
          'connectionStartTime',
          'connectionState',
          'currentServer',
          'trafficStats',
        ]);
      } catch (error) {
        console.error('Failed to clear connection state from storage:', error);
      }

      setIsLoadingIP(true);
      const newIP = await api.getCurrentIP();
      setCurrentIP(newIP);
      setIsLoadingIP(false);

      const location = await detectIPLocation(newIP);
      if (location) {
        setIpLocation(location);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to disconnect';
      setError(errorMessage);
      setConnectionState(ConnectionState.CONNECTED);
      console.error('Disconnect error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ConfigProvider theme={mistVPNTheme}>
      <div className="popup-container">
        <div className="header">
          <div className="header-content">
            <div className="logo-container">
              <ThunderboltOutlined className="logo-icon-large" />
            </div>
            <div className="header-text">
              <Title level={2} className="app-title">
                MistVPN
              </Title>
              <Text className="tagline">Stay Anonymous Anywhere</Text>
            </div>
          </div>
        </div>

        <div className="popup-content">
          {error && (
            <Alert
              message="Error"
              description={error}
              type="error"
              showIcon
              closable
              onClose={() => setError(null)}
              className="error-alert"
            />
          )}

          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <div className="section">
              <Text className="section-label">Select Location:</Text>
              <Select
                showSearch
                placeholder="Select a location"
                value={selectedServerId || undefined}
                onChange={handleLocationChange}
                disabled={isLoading}
                size="large"
                className="location-select"
                style={{ width: '100%' }}
                suffixIcon={(() => {
                  const selectedServer = servers.find((s) => s.id === selectedServerId);
                  return selectedServer ? (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        height: '100%',
                      }}
                    >
                      <FlagIcon
                        countryCode={getCountryCode(selectedServer.country)}
                        size={20}
                        style={{ transform: 'translateY(-2px)' }}
                      />
                    </div>
                  ) : (
                    <EnvironmentOutlined />
                  );
                })()}
                filterOption={(input, option) =>
                  (option?.searchtext ?? '').toLowerCase().includes(input.toLowerCase())
                }
                autoClearSearchValue={true}
                optionFilterProp="searchtext"
                notFoundContent={
                  <div style={{ padding: '12px', textAlign: 'center', color: '#999' }}>
                    No locations found
                  </div>
                }
                optionLabelProp="label"
              >
                {servers.map((server) => (
                  <Select.Option
                    key={server.id}
                    value={server.id}
                    searchtext={`${server.name} ${server.country}`}
                    label={`${server.name} - ${server.country}`}
                  >
                    <Flex justify="space-between" align="center" style={{ width: '100%' }}>
                      <span>
                        {server.name} - {server.country}
                      </span>
                      <FlagIcon countryCode={getCountryCode(server.country)} size={16} />
                    </Flex>
                  </Select.Option>
                ))}
              </Select>
            </div>

            <Button
              type="primary"
              size="large"
              block
              onClick={handleToggleConnection}
              disabled={
                isLoading ||
                !selectedServerId ||
                connectionState === ConnectionState.CONNECTING ||
                connectionState === ConnectionState.DISCONNECTING
              }
              loading={isLoading}
              icon={<PoweroffOutlined />}
              className="connect-button"
              danger={connectionState === ConnectionState.CONNECTED}
            >
              {connectionState === ConnectionState.CONNECTING && 'Connecting...'}
              {connectionState === ConnectionState.DISCONNECTING && 'Disconnecting...'}
              {connectionState === ConnectionState.CONNECTED && 'Disconnect'}
              {connectionState === ConnectionState.DISCONNECTED && 'Connect'}
            </Button>

            <div
              className={`timer-section ${connectionState === ConnectionState.CONNECTED ? 'connected' : 'disconnected'}`}
            >
              <ClockCircleOutlined className="timer-icon" />
              <Text strong className="timer-text">
                {elapsedTime}
              </Text>
            </div>

            {connectionState === ConnectionState.CONNECTED && trafficStats && (
              <Flex justify="center" gap={24} style={{ padding: '8px 0' }}>
                <Space size={6}>
                  <ArrowUpOutlined style={{ fontSize: 14, color: '#52c41a' }} />
                  <Text strong style={{ fontSize: 13 }}>
                    {formatBytes(trafficStats.upload)}
                  </Text>
                </Space>
                <Space size={6}>
                  <ArrowDownOutlined style={{ fontSize: 14, color: '#1677ff' }} />
                  <Text strong style={{ fontSize: 13 }}>
                    {formatBytes(trafficStats.download)}
                  </Text>
                </Space>
              </Flex>
            )}

            <div className="status-section">
              <Flex align="center" gap={8}>
                {connectionState === ConnectionState.CONNECTING && (
                  <>
                    <LoadingOutlined style={{ color: '#faad14' }} />
                    <Badge
                      status="processing"
                      text="Connecting..."
                      className="status-badge"
                      style={{ color: '#faad14' }}
                    />
                  </>
                )}
                {connectionState === ConnectionState.DISCONNECTING && (
                  <>
                    <LoadingOutlined style={{ color: '#ff4d4f' }} />
                    <Badge
                      status="processing"
                      text="Disconnecting..."
                      className="status-badge"
                      style={{ color: '#ff4d4f' }}
                    />
                  </>
                )}
                {connectionState === ConnectionState.CONNECTED && (
                  <>
                    <CheckCircleFilled className="status-icon-success" />
                    <Space size={4}>
                      <Badge
                        status="success"
                        text={currentServer ? `Connected to ${currentServer.name}` : 'Connected'}
                        className="status-badge"
                      />
                    </Space>
                  </>
                )}
                {connectionState === ConnectionState.DISCONNECTED && (
                  <>
                    <CloseCircleFilled className="status-icon-default" />
                    <Badge status="default" text="Disconnected" className="status-badge" />
                  </>
                )}
              </Flex>
            </div>

            <div className="ip-section">
              <Flex justify="space-between" align="center">
                <Space>
                  <GlobalOutlined className="ip-icon" />
                  <Text type="secondary" className="ip-label">
                    Your IP:
                  </Text>
                </Space>
                <Space>
                  {connectionState === ConnectionState.CONNECTED && currentServer ? (
                    <FlagIcon
                      countryCode={getCountryCode(currentServer.country)}
                      size={20}
                      style={{ marginRight: 4 }}
                    />
                  ) : ipLocation ? (
                    <FlagIcon
                      countryCode={ipLocation.countryCode}
                      size={20}
                      style={{ marginRight: 4 }}
                    />
                  ) : null}
                  {isLoadingIP ? (
                    <Spin
                      indicator={<LoadingOutlined style={{ fontSize: 14 }} spin />}
                      size="small"
                    />
                  ) : (
                    <Text copyable code className="ip-value">
                      {currentIP}
                    </Text>
                  )}
                </Space>
              </Flex>
            </div>

            {servers.length === 0 && !isLoading && (
              <Alert
                message="No servers available"
                description="Please check your internet connection and try again."
                type="warning"
                showIcon
                className="warning-alert"
              />
            )}
          </Space>
        </div>
      </div>
    </ConfigProvider>
  );
}

export default IndexPopup;
