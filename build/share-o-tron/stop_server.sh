#!/bin/bash

# Share-O-Tron Server Stop Script

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Configuration
PORT=3000
PID_FILE="share-o-tron.pid"

echo -e "${YELLOW}Stopping Share-O-Tron Server...${NC}"

# Check if PID file exists
if [ ! -f "$PID_FILE" ]; then
    echo -e "${YELLOW}PID file not found. Checking for running processes...${NC}"
    
    # Try to find process by port
    if command -v lsof &> /dev/null; then
        PID=$(lsof -ti:$PORT)
        if [ ! -z "$PID" ]; then
            echo "Found server process on port $PORT (PID: $PID)"
        fi
    fi
    
    if [ -z "$PID" ]; then
        echo -e "${RED}Server doesn't appear to be running${NC}"
        exit 1
    fi
else
    PID=$(cat "$PID_FILE")
    echo "Found PID file with process: $PID"
fi

# Check if process exists
if ! ps -p $PID > /dev/null 2>&1; then
    echo -e "${RED}Process $PID is not running${NC}"
    if [ -f "$PID_FILE" ]; then
        echo "Removing stale PID file..."
        rm "$PID_FILE"
    fi
    exit 1
fi

# Get process info before killing
PROCESS_INFO=$(ps -p $PID -o comm=)
echo "Stopping process: $PROCESS_INFO (PID: $PID)"

# Try graceful shutdown first
kill -TERM $PID 2>/dev/null

# Wait for process to terminate (max 5 seconds)
COUNTER=0
while [ $COUNTER -lt 5 ]; do
    if ! ps -p $PID > /dev/null 2>&1; then
        break
    fi
    sleep 1
    COUNTER=$((COUNTER + 1))
    echo -n "."
done
echo ""

# If still running, force kill
if ps -p $PID > /dev/null 2>&1; then
    echo -e "${YELLOW}Process didn't stop gracefully. Force killing...${NC}"
    kill -9 $PID 2>/dev/null
    sleep 1
fi

# Final check
if ps -p $PID > /dev/null 2>&1; then
    echo -e "${RED}Failed to stop server process${NC}"
    exit 1
else
    echo -e "${GREEN}✓ Server stopped successfully${NC}"
    
    # Clean up PID file
    if [ -f "$PID_FILE" ]; then
        rm "$PID_FILE"
        echo "PID file removed"
    fi
    
    # Check if port is free
    if ! lsof -Pi :$PORT -sTCP:LISTEN -t >/dev/null 2>&1; then
        echo -e "${GREEN}Port $PORT is now free${NC}"
    fi
fi

echo -e ""
echo -e "${YELLOW}To start the server again, run: ./start_server.sh${NC}"