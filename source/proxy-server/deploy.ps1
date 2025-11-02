# ========================================
# MistVPN Proxy Server - Final Deployment Script
# ========================================
# Script này sẽ deploy proxy server lên VPS Azure
# Đã được tối ưu cho VPS có RAM thấp (< 512MB)

param(
    [string]$ServerHost = "20.78.3.68",
    [string]$ServerUser = "quanganh208",
    [string]$SSHKey = "..\id_quanganh208",
    [string]$RemoteDir = "mistvpn-proxy"
)

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "   MistVPN Proxy Server Deployment" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Target Server: $ServerHost" -ForegroundColor Yellow
Write-Host "Remote User: $ServerUser" -ForegroundColor Yellow
Write-Host "Remote Directory: ~/$RemoteDir" -ForegroundColor Yellow
Write-Host ""

# Step 1: Build TypeScript locally
Write-Host "[Step 1/7] Building TypeScript code..." -ForegroundColor Green
try {
    # Ensure we have all dependencies including dev deps for build
    if (-not (Test-Path "node_modules/@types/node")) {
        Write-Host "  Installing dependencies for build..."
        npm install --ignore-scripts
    }

    # Build the TypeScript code
    npm run build

    if (-not (Test-Path "dist/index.js")) {
        throw "Build failed - dist/index.js not found"
    }

    Write-Host "  [OK] Build completed successfully" -ForegroundColor Green
} catch {
    Write-Host "  [ERROR] Build failed: $_" -ForegroundColor Red
    exit 1
}

# Step 2: Verify build output
Write-Host "[Step 2/7] Verifying build output..." -ForegroundColor Green
try {
    # Verify required files exist
    if (-not (Test-Path "package.json")) {
        throw "package.json not found"
    }

    if (-not (Test-Path ".env")) {
        Write-Host "  [WARNING] .env not found, will create default on server" -ForegroundColor Yellow
    }

    Write-Host "  [OK] Build artifacts verified" -ForegroundColor Green
} catch {
    Write-Host "  [ERROR] Verification failed: $_" -ForegroundColor Red
    exit 1
}

# Step 3: Check .env file
Write-Host "[Step 3/7] Checking configuration..." -ForegroundColor Green
if (-not (Test-Path ".env")) {
    Write-Host "  Creating default .env file..."
    $envContent = @"
# Proxy Server Configuration
SOCKS5_PORT=1080
HEALTH_PORT=8080

# Central Backend API (change this to your backend URL)
CENTRAL_API_URL=http://localhost:3000/api
PROXY_API_KEY=mistvpn-proxy-secret-key-change-in-production

# Server Information
SERVER_ID=azure-sea-01
SERVER_NAME=Azure Southeast Asia
SERVER_HOST=$ServerHost
SERVER_PORT=1080
SERVER_COUNTRY=Singapore
SERVER_LOCATION=Southeast Asia

# Logging
LOG_LEVEL=info
"@
    $envContent | Out-File -FilePath ".env" -Encoding UTF8
    Write-Host "  [OK] Created .env file - Please update CENTRAL_API_URL!" -ForegroundColor Yellow
} else {
    Write-Host "  [OK] Using existing .env file" -ForegroundColor Green
}

# Step 4: Stop old service on server
Write-Host "[Step 4/7] Stopping old service on server..." -ForegroundColor Green
try {
    ssh -i "$SSHKey" -o StrictHostKeyChecking=no "${ServerUser}@${ServerHost}" "sudo systemctl stop mistvpn-proxy 2>/dev/null; exit 0"
    Write-Host "  [OK] Old service stopped" -ForegroundColor Green
} catch {
    Write-Host "  [INFO] No existing service to stop" -ForegroundColor Yellow
}

# Step 5: Upload files to server
Write-Host "[Step 5/7] Uploading files to server..." -ForegroundColor Green
try {
    # Clean and create remote directory
    Write-Host "  Preparing remote directory..."
    ssh -i "$SSHKey" -o StrictHostKeyChecking=no "${ServerUser}@${ServerHost}" "rm -rf ~/$RemoteDir && mkdir -p ~/$RemoteDir"

    # Upload files
    Write-Host "  Uploading package.json..."
    scp -i "$SSHKey" -o StrictHostKeyChecking=no package.json "${ServerUser}@${ServerHost}:~/$RemoteDir/"

    Write-Host "  Uploading .env configuration..."
    scp -i "$SSHKey" -o StrictHostKeyChecking=no .env "${ServerUser}@${ServerHost}:~/$RemoteDir/"

    Write-Host "  Uploading built code (dist folder)..."
    scp -i "$SSHKey" -o StrictHostKeyChecking=no -r dist "${ServerUser}@${ServerHost}:~/$RemoteDir/"

    Write-Host "  [OK] All files uploaded successfully" -ForegroundColor Green

    # Install dependencies on server (package by package to avoid OOM)
    Write-Host "  Installing dependencies on server (package by package to avoid OOM)..."

    $packages = @("dotenv", "axios", "pino", "pino-pretty")
    foreach ($pkg in $packages) {
        Write-Host "    Installing $pkg..."
        $cmd = "cd ~/$RemoteDir; npm install $pkg --save --ignore-scripts 2>&1 | grep -v 'npm warn'; exit 0"
        ssh -i "$SSHKey" -o StrictHostKeyChecking=no "${ServerUser}@${ServerHost}" $cmd | Out-Null
    }

    # Verify installation
    Write-Host "  Verifying dependencies..."
    $cmd = "cd ~/$RemoteDir; if [ -d node_modules/pino ] && [ -d node_modules/axios ]; then echo 'OK'; else echo 'FAILED'; fi"
    $verifyResult = ssh -i "$SSHKey" -o StrictHostKeyChecking=no "${ServerUser}@${ServerHost}" $cmd

    if ($verifyResult -ne "OK") {
        throw "Dependency installation failed on server"
    }

    Write-Host "  [OK] Dependencies installed successfully on server" -ForegroundColor Green
} catch {
    Write-Host "  [ERROR] Upload failed: $_" -ForegroundColor Red
    exit 1
}

# Step 6: Create systemd service
Write-Host "[Step 6/7] Setting up systemd service..." -ForegroundColor Green
try {
    $serviceContent = @"
[Unit]
Description=MistVPN SOCKS5 Proxy Server
After=network.target

[Service]
Type=simple
User=$ServerUser
WorkingDirectory=/home/$ServerUser/$RemoteDir
ExecStart=/usr/bin/node dist/index.js
Restart=always
RestartSec=10
Environment=NODE_ENV=production

# Resource limits for low-memory VPS
MemoryMax=200M
CPUQuota=50%

# Logging
StandardOutput=journal
StandardError=journal
SyslogIdentifier=mistvpn-proxy

[Install]
WantedBy=multi-user.target
"@

    # Create service file
    $serviceContent | ssh -i "$SSHKey" -o StrictHostKeyChecking=no "${ServerUser}@${ServerHost}" "sudo tee /etc/systemd/system/mistvpn-proxy.service > /dev/null"

    # Reload systemd and start service
    ssh -i "$SSHKey" -o StrictHostKeyChecking=no "${ServerUser}@${ServerHost}" "sudo systemctl daemon-reload && sudo systemctl enable mistvpn-proxy && sudo systemctl restart mistvpn-proxy"

    Write-Host "  [OK] Service configured and started" -ForegroundColor Green
} catch {
    Write-Host "  [ERROR] Service setup failed: $_" -ForegroundColor Red
    exit 1
}

# Step 7: Verify deployment
Write-Host "[Step 7/7] Verifying deployment..." -ForegroundColor Green
Start-Sleep -Seconds 3

try {
    # Check service status
    $serviceStatus = ssh -i "$SSHKey" -o StrictHostKeyChecking=no "${ServerUser}@${ServerHost}" "sudo systemctl is-active mistvpn-proxy 2>/dev/null"

    if ($serviceStatus -eq "active") {
        Write-Host "  [OK] Service is running!" -ForegroundColor Green

        # Test health endpoint
        Write-Host ""
        Write-Host "Testing health endpoint..."
        try {
            $healthCheck = Invoke-WebRequest -Uri "http://${ServerHost}:8080/health" -TimeoutSec 5
            if ($healthCheck.StatusCode -eq 200) {
                Write-Host "  [OK] Health check passed!" -ForegroundColor Green
            }
        } catch {
            Write-Host "  [WARNING] Health check failed (may need firewall rule)" -ForegroundColor Yellow
        }

    } else {
        Write-Host "  [WARNING] Service status: $serviceStatus" -ForegroundColor Yellow
        Write-Host ""
        Write-Host "Recent logs:" -ForegroundColor Yellow
        ssh -i "$SSHKey" -o StrictHostKeyChecking=no "${ServerUser}@${ServerHost}" "sudo journalctl -u mistvpn-proxy -n 20 --no-pager"
    }
} catch {
    Write-Host "  [WARNING] Could not verify service status" -ForegroundColor Yellow
}

# Final summary
Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "    DEPLOYMENT COMPLETE!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Server Information:" -ForegroundColor Cyan
Write-Host "  SOCKS5 Proxy: ${ServerHost}:1080"
Write-Host "  Health Check: http://${ServerHost}:8080/health"
Write-Host ""
Write-Host "Useful Commands:" -ForegroundColor Cyan
Write-Host "  View logs:    ssh -i $SSHKey ${ServerUser}@${ServerHost} 'sudo journalctl -u mistvpn-proxy -f'"
Write-Host "  Restart:      ssh -i $SSHKey ${ServerUser}@${ServerHost} 'sudo systemctl restart mistvpn-proxy'"
Write-Host "  Stop:         ssh -i $SSHKey ${ServerUser}@${ServerHost} 'sudo systemctl stop mistvpn-proxy'"
Write-Host "  Status:       ssh -i $SSHKey ${ServerUser}@${ServerHost} 'sudo systemctl status mistvpn-proxy'"
Write-Host ""
Write-Host "IMPORTANT:" -ForegroundColor Yellow
Write-Host "  1. Update .env file with your backend API URL"
Write-Host "  2. Ensure your backend is running for proxy registration"
Write-Host "  3. Open firewall ports 1080 and 8080 if needed"
Write-Host ""