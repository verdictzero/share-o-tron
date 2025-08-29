#!/bin/bash

# Share-O-Tron Service Uninstallation Script

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}═══════════════════════════════════════════════════${NC}"
echo -e "${BLUE}   Share-O-Tron Service Uninstallation Script     ${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════${NC}"
echo ""

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    echo -e "${RED}This script must be run as root (use sudo)${NC}"
    echo -e "${YELLOW}Usage: sudo ./uninstall_service.sh${NC}"
    exit 1
fi

SERVICE_FILE="/etc/systemd/system/share-o-tron.service"

# Check if service exists
if [ ! -f "$SERVICE_FILE" ]; then
    echo -e "${YELLOW}Service file not found. Service may not be installed.${NC}"
else
    echo -e "${YELLOW}Stopping Share-O-Tron service...${NC}"
    systemctl stop share-o-tron 2>/dev/null
    
    echo -e "${YELLOW}Disabling automatic startup...${NC}"
    systemctl disable share-o-tron 2>/dev/null
    
    echo -e "${YELLOW}Removing service file...${NC}"
    rm -f "$SERVICE_FILE"
    
    echo -e "${YELLOW}Reloading systemd daemon...${NC}"
    systemctl daemon-reload
    
    echo -e "${GREEN}✓ Service uninstalled successfully${NC}"
fi

# Clean up any running processes
WORKDIR=$(dirname "$0")
if [ -f "$WORKDIR/share-o-tron.pid" ]; then
    PID=$(cat "$WORKDIR/share-o-tron.pid")
    if ps -p $PID > /dev/null 2>&1; then
        echo -e "${YELLOW}Stopping standalone instance (PID: $PID)...${NC}"
        kill $PID 2>/dev/null
    fi
    rm "$WORKDIR/share-o-tron.pid"
fi

echo ""
echo -e "${GREEN}═══════════════════════════════════════════════════${NC}"
echo -e "${GREEN}     Uninstallation Complete!${NC}"
echo -e "${GREEN}═══════════════════════════════════════════════════${NC}"
echo ""
echo -e "${BLUE}You can still run the server manually:${NC}"
echo -e "  ${YELLOW}./start_server.sh${NC}  - Start the server"
echo -e "  ${YELLOW}./stop_server.sh${NC}   - Stop the server"
echo ""
echo -e "${BLUE}To reinstall as a service:${NC}"
echo -e "  ${YELLOW}sudo ./install_service.sh${NC}"