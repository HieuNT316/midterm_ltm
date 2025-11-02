# MistVPN Proxy Server (Demo)

Simple SOCKS5 proxy server for MistVPN demo - **NO AUTHENTICATION**.

## Features

- SOCKS5 protocol support (IPv4, IPv6, domain names)
- Connection tracking and statistics
- Health check endpoint
- Detailed logging with Pino
- Zero authentication (demo only)

## Quick Start

### Development

```bash
# Install dependencies
yarn install

# Run in development mode
yarn dev

# Or with custom ports
SOCKS5_PORT=1080 HEALTH_PORT=8080 yarn dev
```

### Production

```bash
# Build
yarn build

# Run
yarn start

# Or with PM2
pm2 start dist/index.js --name mistvpn-proxy
```

## Environment Variables

| Variable    | Default | Description                |
| ----------- | ------- | -------------------------- |
| SOCKS5_PORT | 1080    | SOCKS5 proxy port          |
| HEALTH_PORT | 8080    | Health check HTTP port     |
| LOG_LEVEL   | info    | Log level (debug/info/...) |

## API Endpoints

### Health Check

```bash
curl http://localhost:8080/health
```

Response:

```json
{
  "status": "healthy",
  "timestamp": "2025-10-30T...",
  "uptime": 123.456,
  "activeConnections": 2,
  "totalConnections": 15
}
```

### Statistics

```bash
curl http://localhost:8080/stats
```

Response:

```json
{
  "timestamp": "2025-10-30T...",
  "uptime": 123.456,
  "memory": { ... },
  "totalConnections": 15,
  "activeConnections": 2,
  "connections": [...]
}
```

## Testing

### Test with curl

```bash
# Set SOCKS5 proxy
export https_proxy=socks5://localhost:1080
export http_proxy=socks5://localhost:1080

# Make request
curl https://api.ipify.org?format=json

# Should show proxy server IP, not your IP
```

### Test with Chrome Extension

1. Configure proxy in extension:
   - Host: localhost (or server IP)
   - Port: 1080
   - Protocol: SOCKS5
2. Enable proxy
3. Visit https://whatismyipaddress.com
4. Should show proxy server IP

## Deployment

### Option 1: Automated Deployment Script (Recommended)

**Deploy tự động lên VPS với một lệnh!**

#### Windows (PowerShell)

```powershell
powershell -ExecutionPolicy Bypass -File deploy-final.ps1
```

#### Linux / macOS / Git Bash

```bash
./deploy-final.sh
```

Script sẽ tự động:

- Build TypeScript code
- Cài đặt production dependencies
- Upload files lên server qua SSH
- Cấu hình systemd service
- Verify deployment thành công

📖 **Xem hướng dẫn chi tiết**: [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md)

### Option 2: PM2 (Manual)

```bash
# Install PM2 globally
npm install -g pm2

# Build and start
yarn build
pm2 start dist/index.js --name mistvpn-proxy

# Auto-restart on reboot
pm2 startup
pm2 save
```

### Option 3: Docker

```bash
# Build image
docker build -t mistvpn-proxy .

# Run container
docker run -d \
  --name mistvpn-proxy \
  -p 1080:1080 \
  -p 8080:8080 \
  mistvpn-proxy
```

### Option 4: systemd (Manual)

```bash
# Create service file
sudo nano /etc/systemd/system/mistvpn-proxy.service

# Enable and start
sudo systemctl enable mistvpn-proxy
sudo systemctl start mistvpn-proxy
```

## Security Warning

This demo version has **NO AUTHENTICATION**. Anyone who can reach the proxy port can use it.

For production:

- Add JWT token validation
- Implement rate limiting
- Add IP whitelist
- Use firewall rules
- Monitor usage

## Architecture

```
Client (Browser Extension)
        |
        | SOCKS5 Protocol
        ▼
    SOCKS5 Server (:1080)
        |
        | TCP Connection
        ▼
    Target Website

Health Check HTTP Server (:8080)
        ▲
        | GET /health, /stats
        |
    Monitoring/Extension
```

## Logs

Logs show:

- New connections (client IP)
- Target host/port
- Connection duration
- Bytes sent/received
- Errors and failures

Example:

```
10:30:15 INFO: New connection { connectionId: 'conn-1', clientAddress: '127.0.0.1:54321' }
10:30:15 INFO: Connecting to target { connectionId: 'conn-1', targetHost: 'example.com', targetPort: 443 }
10:30:15 INFO: Connected to target { connectionId: 'conn-1' }
10:30:20 INFO: Connection closed { connectionId: 'conn-1', duration: 5000, bytesReceived: 12345, bytesSent: 678 }
```

## Troubleshooting

### Port already in use

```bash
# Check what's using the port
lsof -i :1080
netstat -an | grep 1080

# Kill the process
kill -9 <PID>
```

### Connection refused

- Check firewall rules
- Verify server is running: `curl http://localhost:8080/health`
- Check logs for errors

### Slow connections

- Check server resources (CPU, memory)
- Check network latency to target
- Review connection stats: `curl http://localhost:8080/stats`

## License

MIT
