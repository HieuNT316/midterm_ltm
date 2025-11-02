#!/bin/bash
# ========================================
# MistVPN Proxy Server - Final Deployment Script
# ========================================
# Script này sẽ deploy proxy server lên VPS Azure
# Đã được tối ưu cho VPS có RAM thấp (< 512MB)

set -e  # Exit on error

# Configuration
SERVER_HOST="${1:-20.78.3.68}"
SERVER_USER="${2:-quanganh208}"
SSH_KEY="${3:-/Users/quanganh208/.ssh/id_quanganh208}"
REMOTE_DIR="mistvpn-proxy"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Helper functions
print_header() {
    echo ""
    echo -e "${CYAN}========================================${NC}"
    echo -e "${CYAN}$1${NC}"
    echo -e "${CYAN}========================================${NC}"
    echo ""
}

print_step() {
    echo -e "${GREEN}$1${NC}"
}

print_info() {
    echo -e "  ${YELLOW}$1${NC}"
}

print_success() {
    echo -e "  ${GREEN}[OK] $1${NC}"
}

print_error() {
    echo -e "  ${RED}[ERROR] $1${NC}"
}

print_warning() {
    echo -e "  ${YELLOW}[WARNING] $1${NC}"
}

# Main deployment
print_header "MistVPN Proxy Server Deployment"
echo -e "${YELLOW}Target Server: $SERVER_HOST${NC}"
echo -e "${YELLOW}Remote User: $SERVER_USER${NC}"
echo -e "${YELLOW}Remote Directory: ~/$REMOTE_DIR${NC}"
echo ""

# Step 1: Build TypeScript locally
print_step "[Step 1/7] Building TypeScript code..."
if [ ! -d "node_modules/@types/node" ]; then
    print_info "Installing dependencies for build..."
    npm install --ignore-scripts
fi

npm run build

if [ ! -f "dist/index.js" ]; then
    print_error "Build failed - dist/index.js not found"
    exit 1
fi

print_success "Build completed successfully"

# Step 2: Verify build output
print_step "[Step 2/7] Verifying build output..."

# Verify required files exist
if [ ! -f "package.json" ]; then
    print_error "package.json not found"
    exit 1
fi

if [ ! -f ".env" ]; then
    print_warning ".env not found, will create default on server"
fi

print_success "Build artifacts verified"

# Step 3: Check .env file
print_step "[Step 3/7] Checking configuration..."
if [ ! -f ".env" ]; then
    print_info "Creating default .env file..."
    cat > .env <<EOF
# Proxy Server Configuration
SOCKS5_PORT=1080
HEALTH_PORT=8080

# Central Backend API (change this to your backend URL)
CENTRAL_API_URL=http://localhost:3000/api
PROXY_API_KEY=mistvpn-proxy-secret-key-change-in-production

# Server Information
SERVER_ID=azure-sea-01
SERVER_NAME=Azure Southeast Asia
SERVER_HOST=$SERVER_HOST
SERVER_PORT=1080
SERVER_COUNTRY=Singapore
SERVER_LOCATION=Southeast Asia

# Logging
LOG_LEVEL=info
EOF
    print_warning "Created .env file - Please update CENTRAL_API_URL!"
else
    print_success "Using existing .env file"
fi

# Step 4: Stop old service on server
print_step "[Step 4/7] Stopping old service on server..."
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=no "${SERVER_USER}@${SERVER_HOST}" \
    "sudo systemctl stop mistvpn-proxy 2>/dev/null; exit 0" || true
print_success "Old service stopped"

# Step 5: Upload files to server
print_step "[Step 5/7] Uploading files to server..."

# Clean and create remote directory
print_info "Preparing remote directory..."
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=no "${SERVER_USER}@${SERVER_HOST}" \
    "rm -rf ~/$REMOTE_DIR && mkdir -p ~/$REMOTE_DIR"

# Upload files
print_info "Uploading package.json..."
scp -i "$SSH_KEY" -o StrictHostKeyChecking=no package.json \
    "${SERVER_USER}@${SERVER_HOST}:~/$REMOTE_DIR/"

print_info "Uploading .env configuration..."
scp -i "$SSH_KEY" -o StrictHostKeyChecking=no .env \
    "${SERVER_USER}@${SERVER_HOST}:~/$REMOTE_DIR/"

print_info "Uploading built code (dist folder)..."
scp -i "$SSH_KEY" -o StrictHostKeyChecking=no -r dist \
    "${SERVER_USER}@${SERVER_HOST}:~/$REMOTE_DIR/"

print_success "All files uploaded successfully"

# Install dependencies on server
print_info "Installing dependencies on server (package by package to avoid OOM)..."

# Install critical packages one by one
PACKAGES=("dotenv" "axios" "pino" "pino-pretty")
for pkg in "${PACKAGES[@]}"; do
    print_info "  Installing $pkg..."
    ssh -i "$SSH_KEY" -o StrictHostKeyChecking=no "${SERVER_USER}@${SERVER_HOST}" \
        "cd ~/$REMOTE_DIR && npm install $pkg --save --ignore-scripts 2>&1 | grep -v 'npm warn' || true"
done

# Verify installation
print_info "Verifying dependencies..."
VERIFY_RESULT=$(ssh -i "$SSH_KEY" -o StrictHostKeyChecking=no "${SERVER_USER}@${SERVER_HOST}" \
    "cd ~/$REMOTE_DIR && test -d node_modules/pino && test -d node_modules/axios && echo 'OK' || echo 'FAILED'")

if [ "$VERIFY_RESULT" != "OK" ]; then
    print_error "Dependency installation failed!"
    exit 1
fi

print_success "Dependencies installed successfully on server"

# Step 6: Create systemd service
print_step "[Step 6/7] Setting up systemd service..."
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=no "${SERVER_USER}@${SERVER_HOST}" \
    "sudo tee /etc/systemd/system/mistvpn-proxy.service > /dev/null" <<EOF
[Unit]
Description=MistVPN SOCKS5 Proxy Server
After=network.target

[Service]
Type=simple
User=$SERVER_USER
WorkingDirectory=/home/$SERVER_USER/$REMOTE_DIR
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
EOF

# Reload systemd and start service
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=no "${SERVER_USER}@${SERVER_HOST}" \
    "sudo systemctl daemon-reload && sudo systemctl enable mistvpn-proxy && sudo systemctl restart mistvpn-proxy"

print_success "Service configured and started"

# Step 7: Verify deployment
print_step "[Step 7/7] Verifying deployment..."
sleep 3

# Check service status
SERVICE_STATUS=$(ssh -i "$SSH_KEY" -o StrictHostKeyChecking=no "${SERVER_USER}@${SERVER_HOST}" \
    "sudo systemctl is-active mistvpn-proxy 2>/dev/null" || echo "unknown")

if [ "$SERVICE_STATUS" = "active" ]; then
    print_success "Service is running!"

    # Test health endpoint
    echo ""
    echo "Testing health endpoint..."
    if curl -f -s -m 5 "http://${SERVER_HOST}:8080/health" > /dev/null 2>&1; then
        print_success "Health check passed!"
    else
        print_warning "Health check failed (may need firewall rule)"
    fi
else
    print_warning "Service status: $SERVICE_STATUS"
    echo ""
    echo -e "${YELLOW}Recent logs:${NC}"
    ssh -i "$SSH_KEY" -o StrictHostKeyChecking=no "${SERVER_USER}@${SERVER_HOST}" \
        "sudo journalctl -u mistvpn-proxy -n 20 --no-pager"
fi

# Final summary
print_header "DEPLOYMENT COMPLETE!"
echo -e "${CYAN}Server Information:${NC}"
echo "  SOCKS5 Proxy: ${SERVER_HOST}:1080"
echo "  Health Check: http://${SERVER_HOST}:8080/health"
echo ""
echo -e "${CYAN}Useful Commands:${NC}"
echo "  View logs:    ssh -i $SSH_KEY ${SERVER_USER}@${SERVER_HOST} 'sudo journalctl -u mistvpn-proxy -f'"
echo "  Restart:      ssh -i $SSH_KEY ${SERVER_USER}@${SERVER_HOST} 'sudo systemctl restart mistvpn-proxy'"
echo "  Stop:         ssh -i $SSH_KEY ${SERVER_USER}@${SERVER_HOST} 'sudo systemctl stop mistvpn-proxy'"
echo "  Status:       ssh -i $SSH_KEY ${SERVER_USER}@${SERVER_HOST} 'sudo systemctl status mistvpn-proxy'"
echo ""
echo -e "${YELLOW}IMPORTANT:${NC}"
echo "  1. Update .env file with your backend API URL"
echo "  2. Ensure your backend is running for proxy registration"
echo "  3. Open firewall ports 1080 and 8080 if needed"
echo ""