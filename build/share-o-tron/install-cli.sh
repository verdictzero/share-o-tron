#!/bin/bash

# Share-O-Tron CLI Installation Script

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLI_SCRIPT="$SCRIPT_DIR/sot-git"
INSTALL_DIR="/usr/local/bin"
CLI_NAME="sot-git"

echo -e "${BLUE}═══════════════════════════════════════════════════${NC}"
echo -e "${BLUE}     Share-O-Tron CLI Installation Script         ${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════${NC}"
echo ""

# Check if script exists
if [ ! -f "$CLI_SCRIPT" ]; then
    echo -e "${RED}Error: CLI script not found at $CLI_SCRIPT${NC}"
    exit 1
fi

# Check for required dependencies
echo -e "${YELLOW}Checking dependencies...${NC}"

# Check for curl
if ! command -v curl &> /dev/null; then
    echo -e "${RED}Error: curl is required but not installed${NC}"
    echo "Please install curl and try again"
    exit 1
fi

# Check for python3
if ! command -v python3 &> /dev/null; then
    echo -e "${RED}Warning: python3 not found${NC}"
    echo -e "${YELLOW}Python3 is required for JSON parsing in the CLI tool${NC}"
    echo -e "${YELLOW}Please install python3 for full functionality${NC}"
else
    echo -e "${GREEN}✓ python3 found${NC}"
fi

echo -e "${GREEN}✓ curl found${NC}"

# Check if running as root for system-wide installation
if [ "$EUID" -eq 0 ]; then
    echo -e "${YELLOW}Installing system-wide to $INSTALL_DIR...${NC}"
    INSTALL_PATH="$INSTALL_DIR/$CLI_NAME"
else
    echo -e "${YELLOW}Installing to user directory...${NC}"
    INSTALL_DIR="$HOME/.local/bin"
    INSTALL_PATH="$INSTALL_DIR/$CLI_NAME"
    
    # Create directory if it doesn't exist
    mkdir -p "$INSTALL_DIR"
    
    # Check if ~/.local/bin is in PATH
    if [[ ":$PATH:" != *":$HOME/.local/bin:"* ]]; then
        echo -e "${YELLOW}Warning: $HOME/.local/bin is not in your PATH${NC}"
        echo -e "${YELLOW}Add this line to your ~/.bashrc or ~/.zshrc:${NC}"
        echo -e "${BLUE}export PATH=\"\$HOME/.local/bin:\$PATH\"${NC}"
    fi
fi

# Copy the CLI script
echo -e "${YELLOW}Installing CLI script...${NC}"
cp "$CLI_SCRIPT" "$INSTALL_PATH"

if [ $? -ne 0 ]; then
    echo -e "${RED}Error: Failed to copy CLI script${NC}"
    exit 1
fi

# Make it executable
chmod +x "$INSTALL_PATH"

echo -e "${GREEN}✓ CLI script installed to $INSTALL_PATH${NC}"

# Test installation
echo -e "${YELLOW}Testing installation...${NC}"
if command -v "$CLI_NAME" &> /dev/null; then
    echo -e "${GREEN}✓ CLI tool is accessible from PATH${NC}"
    
    # Show version
    "$CLI_NAME" version 2>/dev/null
else
    echo -e "${YELLOW}Warning: CLI tool not found in PATH${NC}"
    echo -e "${BLUE}You can run it directly: $INSTALL_PATH${NC}"
fi

echo ""
echo -e "${GREEN}═══════════════════════════════════════════════════${NC}"
echo -e "${GREEN}          Installation Complete!                   ${NC}"
echo -e "${GREEN}═══════════════════════════════════════════════════${NC}"
echo ""
echo -e "${BLUE}Next Steps:${NC}"
echo -e "1. Start your Share-O-Tron server"
echo -e "2. Setup the CLI connection:"
echo -e "   ${YELLOW}$CLI_NAME setup http://your-server:3000 your_admin_password${NC}"
echo -e "3. List available repositories:"
echo -e "   ${YELLOW}$CLI_NAME repos${NC}"
echo -e "4. Execute git commands:"
echo -e "   ${YELLOW}$CLI_NAME git repo-name \"status\"${NC}"
echo -e "   ${YELLOW}$CLI_NAME pull repo-name${NC}"
echo -e "   ${YELLOW}$CLI_NAME push repo-name${NC}"
echo ""
echo -e "${BLUE}For help:${NC}"
echo -e "   ${YELLOW}$CLI_NAME help${NC}"
echo ""
echo -e "${BLUE}Examples:${NC}"
echo -e "   ${YELLOW}$CLI_NAME setup http://192.168.1.100:3000 mypassword${NC}"
echo -e "   ${YELLOW}$CLI_NAME status my-project${NC}"
echo -e "   ${YELLOW}$CLI_NAME git my-project \"commit -m 'Update from CLI'\"${NC}"
echo -e "   ${YELLOW}$CLI_NAME log my-project 5${NC}"

# Create desktop shortcut if on a GUI system
if [ -n "$XDG_DATA_HOME" ] || [ -n "$HOME" ]; then
    DESKTOP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
    if [ -d "$DESKTOP_DIR" ]; then
        echo -e "${YELLOW}Creating desktop integration...${NC}"
        cat > "$DESKTOP_DIR/shareotron-cli.desktop" << EOF
[Desktop Entry]
Name=Share-O-Tron CLI
Comment=Git CLI Bridge for Share-O-Tron
Exec=x-terminal-emulator -e $CLI_NAME help
Icon=utilities-terminal
Type=Application
Categories=Development;VersionControl;
Terminal=true
EOF
        echo -e "${GREEN}✓ Desktop integration created${NC}"
    fi
fi

echo ""
echo -e "${GREEN}Happy coding with Share-O-Tron! 🚀${NC}"