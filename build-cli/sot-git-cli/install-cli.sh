#!/bin/bash

# Share-O-Tron CLI Tool Installer
# Installs only the CLI tool for connecting to remote Share-O-Tron servers

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m'

CLI_NAME="sot-git"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo -e "${BLUE}═══════════════════════════════════════════════════${NC}"
echo -e "${BLUE}     Share-O-Tron CLI Tool Installer               ${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════${NC}"
echo ""

print_step() {
    echo -e "${YELLOW}➜ $1${NC}"
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

# Check dependencies
print_step "Checking dependencies..."

if ! command -v curl &> /dev/null; then
    print_error "curl is required but not installed"
    echo "Please install curl and try again"
    exit 1
fi
print_success "curl found"

if ! command -v python3 &> /dev/null; then
    echo -e "${YELLOW}Warning: python3 not found${NC}"
    echo -e "${YELLOW}Python3 is recommended for better JSON parsing${NC}"
else
    print_success "python3 found"
fi

# Install CLI tool and GUI
print_step "Installing CLI tool and GUI..."

if [[ "$EUID" -eq 0 ]] || [[ -w "/usr/local/bin" ]]; then
    # System-wide installation
    cp "$SCRIPT_DIR/$CLI_NAME" "/usr/local/bin/"
    cp "$SCRIPT_DIR/sot-git-gui" "/usr/local/bin/"
    cp "$SCRIPT_DIR/sot-git-bridge.py" "/usr/local/bin/"
    cp "$SCRIPT_DIR/sot-git-gui.html" "/usr/local/bin/"
    chmod +x "/usr/local/bin/$CLI_NAME"
    chmod +x "/usr/local/bin/sot-git-gui"
    chmod +x "/usr/local/bin/sot-git-bridge.py"
    print_success "CLI and GUI installed to /usr/local/bin/"
    INSTALL_PATH="/usr/local/bin/$CLI_NAME"
    GUI_PATH="/usr/local/bin/sot-git-gui"
else
    # User installation
    mkdir -p "$HOME/.local/bin"
    cp "$SCRIPT_DIR/$CLI_NAME" "$HOME/.local/bin/"
    cp "$SCRIPT_DIR/sot-git-gui" "$HOME/.local/bin/"
    cp "$SCRIPT_DIR/sot-git-bridge.py" "$HOME/.local/bin/"
    cp "$SCRIPT_DIR/sot-git-gui.html" "$HOME/.local/bin/"
    chmod +x "$HOME/.local/bin/$CLI_NAME"
    chmod +x "$HOME/.local/bin/sot-git-gui"
    chmod +x "$HOME/.local/bin/sot-git-bridge.py"
    print_success "CLI and GUI installed to ~/.local/bin/"
    INSTALL_PATH="$HOME/.local/bin/$CLI_NAME"
    GUI_PATH="$HOME/.local/bin/sot-git-gui"
    
    # Check if ~/.local/bin is in PATH
    if [[ ":$PATH:" != *":$HOME/.local/bin:"* ]]; then
        echo -e "${YELLOW}Warning: ~/.local/bin is not in your PATH${NC}"
        echo -e "${YELLOW}Add this line to your shell configuration:${NC}"
        echo -e "${BLUE}export PATH=\"\$HOME/.local/bin:\$PATH\"${NC}"
        echo ""
        
        # Try to add to shell config
        SHELL_RC=""
        if [[ "$SHELL" == *"bash"* ]]; then
            SHELL_RC="$HOME/.bashrc"
        elif [[ "$SHELL" == *"zsh"* ]]; then
            SHELL_RC="$HOME/.zshrc"
        fi
        
        if [[ -n "$SHELL_RC" ]]; then
            echo -e "${YELLOW}Add to PATH automatically? (y/N):${NC}"
            read -n 1 -r
            echo
            if [[ $REPLY =~ ^[Yy]$ ]]; then
                if ! grep -q "\.local/bin" "$SHELL_RC" 2>/dev/null; then
                    echo 'export PATH="$HOME/.local/bin:$PATH"' >> "$SHELL_RC"
                    print_success "Added to $SHELL_RC"
                    echo -e "${YELLOW}Run: source $SHELL_RC${NC}"
                fi
            fi
        fi
    fi
fi

# Test installation
print_step "Testing installation..."
if command -v "$CLI_NAME" &> /dev/null; then
    print_success "CLI tool is accessible from PATH"
    "$CLI_NAME" version
else
    echo -e "${YELLOW}Note: Run directly with: $INSTALL_PATH${NC}"
fi

echo ""
echo -e "${GREEN}═══════════════════════════════════════════════════${NC}"
echo -e "${GREEN}          CLI Installation Complete!               ${NC}"
echo -e "${GREEN}═══════════════════════════════════════════════════${NC}"
echo ""

echo -e "${BLUE}Next Steps:${NC}"
echo "1. Use the GUI (Recommended for beginners):"
echo -e "   ${YELLOW}sot-git-gui${NC}"
echo ""
echo "2. Or use command line to connect to server:"
echo -e "   ${YELLOW}$CLI_NAME setup http://server-ip:3000 admin_password${NC}"
echo ""
echo "3. List available repositories:"
echo -e "   ${YELLOW}$CLI_NAME repos${NC}"
echo ""
echo "4. Perform Git operations:"
echo -e "   ${YELLOW}$CLI_NAME status repo-name${NC}"
echo -e "   ${YELLOW}$CLI_NAME pull repo-name${NC}"
echo -e "   ${YELLOW}$CLI_NAME git repo-name 'commit -m \"message\"'${NC}"
echo ""
echo "5. Get help:"
echo -e "   ${YELLOW}$CLI_NAME help${NC}"
echo ""

echo -e "${BLUE}Examples:${NC}"
echo -e "   ${YELLOW}$CLI_NAME setup http://192.168.1.100:3000 mypassword${NC}"
echo -e "   ${YELLOW}$CLI_NAME git my-project 'status'${NC}"
echo -e "   ${YELLOW}$CLI_NAME push my-project${NC}"
echo ""

echo -e "${GREEN}Ready to connect to Share-O-Tron servers! 🚀${NC}"
