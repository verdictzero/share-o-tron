#!/bin/bash

# Share-O-Tron Server Start Script

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Configuration
PORT=3000
PID_FILE="share-o-tron.pid"
LOG_FILE="share-o-tron.log"

echo -e "${YELLOW}Starting Share-O-Tron Server...${NC}"

# Check if server is already running
if [ -f "$PID_FILE" ]; then
    PID=$(cat "$PID_FILE")
    if ps -p $PID > /dev/null 2>&1; then
        echo -e "${RED}Server is already running with PID: $PID${NC}"
        echo "Use ./stop_server.sh to stop it first"
        exit 1
    else
        echo "Removing stale PID file..."
        rm "$PID_FILE"
    fi
fi

# Check if port is already in use
if lsof -Pi :$PORT -sTCP:LISTEN -t >/dev/null ; then
    echo -e "${RED}Port $PORT is already in use!${NC}"
    echo "Another process is using this port. Please stop it first or change the port."
    exit 1
fi

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}Installing dependencies...${NC}"
    npm install
    if [ $? -ne 0 ]; then
        echo -e "${RED}Failed to install dependencies${NC}"
        exit 1
    fi
fi

# Start the server in background
nohup npm start > "$LOG_FILE" 2>&1 &
SERVER_PID=$!

# Save PID
echo $SERVER_PID > "$PID_FILE"

# Wait a moment for server to start
sleep 2

# Check if server started successfully
if ps -p $SERVER_PID > /dev/null; then
    echo -e "${GREEN}✓ Share-O-Tron Server started successfully!${NC}"
    echo -e "  PID: $SERVER_PID"
    echo -e "  Log file: $LOG_FILE"
    echo -e ""
    echo -e "${GREEN}Access URLs:${NC}"
    echo -e "  Main Interface: http://localhost:$PORT"
    echo -e "  Admin Panel: http://localhost:$PORT/admin.html"
    echo -e ""
    
    # Get local IP addresses
    echo -e "${GREEN}Network Access:${NC}"
    if command -v ip &> /dev/null; then
        IP_ADDRESSES=$(ip -4 addr show | grep -oP '(?<=inet\s)\d+(\.\d+){3}' | grep -v '127.0.0.1')
        for ip in $IP_ADDRESSES; do
            echo -e "  http://$ip:$PORT"
        done
    elif command -v ifconfig &> /dev/null; then
        IP_ADDRESSES=$(ifconfig | grep -oP '(?<=inet\s)\d+(\.\d+){3}' | grep -v '127.0.0.1')
        for ip in $IP_ADDRESSES; do
            echo -e "  http://$ip:$PORT"
        done
    fi
    
    echo -e ""
    echo -e "${YELLOW}To stop the server, run: ./stop_server.sh${NC}"
    echo -e "${YELLOW}To view logs, run: tail -f $LOG_FILE${NC}"
else
    echo -e "${RED}Failed to start server. Check $LOG_FILE for details${NC}"
    rm "$PID_FILE"
    exit 1
fi