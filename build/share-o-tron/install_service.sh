#!/bin/bash

# Share-O-Tron Service Installation Script

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}═══════════════════════════════════════════════════${NC}"
echo -e "${BLUE}     Share-O-Tron Service Installation Script     ${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════${NC}"
echo ""

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    echo -e "${RED}This script must be run as root (use sudo)${NC}"
    echo -e "${YELLOW}Usage: sudo ./install_service.sh${NC}"
    exit 1
fi

# Get the actual user who ran sudo
ACTUAL_USER=${SUDO_USER:-$(whoami)}
WORKDIR=$(pwd)

echo -e "${YELLOW}Configuration:${NC}"
echo -e "  User: $ACTUAL_USER"
echo -e "  Working Directory: $WORKDIR"
echo ""

# Check if systemd is available
if ! command -v systemctl &> /dev/null; then
    echo -e "${RED}systemd is not available on this system${NC}"
    echo -e "${YELLOW}Alternative: You can add the start script to your user's crontab:${NC}"
    echo -e "  1. Run: crontab -e"
    echo -e "  2. Add: @reboot cd $WORKDIR && ./start_server.sh"
    exit 1
fi

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo -e "${RED}Node.js is not installed${NC}"
    echo "Please install Node.js first"
    exit 1
fi

NODE_PATH=$(which node)
echo -e "${GREEN}✓ Node.js found at: $NODE_PATH${NC}"

# Create service file from template
SERVICE_FILE="/etc/systemd/system/share-o-tron.service"
echo -e "${YELLOW}Creating service file...${NC}"

cat > "$SERVICE_FILE" << EOF
[Unit]
Description=Share-O-Tron File Manager Service
After=network.target
Wants=network-online.target

[Service]
Type=simple
User=$ACTUAL_USER
WorkingDirectory=$WORKDIR
ExecStart=$NODE_PATH $WORKDIR/server.js
Restart=always
RestartSec=10
StandardOutput=append:$WORKDIR/share-o-tron.log
StandardError=append:$WORKDIR/share-o-tron.error.log
Environment="NODE_ENV=production"

# Security settings
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF

echo -e "${GREEN}✓ Service file created${NC}"

# Stop the current running instance if any
echo -e "${YELLOW}Checking for running instances...${NC}"
if [ -f "$WORKDIR/share-o-tron.pid" ]; then
    PID=$(cat "$WORKDIR/share-o-tron.pid")
    if ps -p $PID > /dev/null 2>&1; then
        echo "Stopping current instance (PID: $PID)..."
        kill $PID 2>/dev/null
        sleep 2
    fi
    rm "$WORKDIR/share-o-tron.pid"
fi

# Also check if service is already running
if systemctl is-active --quiet share-o-tron; then
    echo "Stopping existing service..."
    systemctl stop share-o-tron
fi

# Reload systemd
echo -e "${YELLOW}Reloading systemd daemon...${NC}"
systemctl daemon-reload

# Enable the service
echo -e "${YELLOW}Enabling service for automatic startup...${NC}"
systemctl enable share-o-tron

# Start the service
echo -e "${YELLOW}Starting Share-O-Tron service...${NC}"
systemctl start share-o-tron

# Wait a moment
sleep 2

# Check status
if systemctl is-active --quiet share-o-tron; then
    echo -e "${GREEN}✓ Service started successfully!${NC}"
    echo ""
    echo -e "${GREEN}═══════════════════════════════════════════════════${NC}"
    echo -e "${GREEN}     Installation Complete!${NC}"
    echo -e "${GREEN}═══════════════════════════════════════════════════${NC}"
    echo ""
    echo -e "${BLUE}Service Management Commands:${NC}"
    echo -e "  Start:   ${YELLOW}sudo systemctl start share-o-tron${NC}"
    echo -e "  Stop:    ${YELLOW}sudo systemctl stop share-o-tron${NC}"
    echo -e "  Restart: ${YELLOW}sudo systemctl restart share-o-tron${NC}"
    echo -e "  Status:  ${YELLOW}sudo systemctl status share-o-tron${NC}"
    echo -e "  Logs:    ${YELLOW}sudo journalctl -u share-o-tron -f${NC}"
    echo ""
    echo -e "${BLUE}To disable automatic startup:${NC}"
    echo -e "  ${YELLOW}sudo systemctl disable share-o-tron${NC}"
    echo ""
    echo -e "${BLUE}To uninstall the service:${NC}"
    echo -e "  ${YELLOW}sudo ./uninstall_service.sh${NC}"
    echo ""
    echo -e "${GREEN}Access URLs:${NC}"
    echo -e "  Main Interface: http://localhost:3000"
    echo -e "  Admin Panel: http://localhost:3000/admin.html"
else
    echo -e "${RED}Failed to start service${NC}"
    echo "Check logs with: sudo journalctl -u share-o-tron -n 50"
    exit 1
fi