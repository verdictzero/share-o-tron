#!/bin/bash

# Share-O-Tron Complete Installation Script
# Installs server, CLI, both GUIs, creates desktop icons, and sets up auto-startup

set -euo pipefail

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m'

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALL_DIR="${INSTALL_DIR:-$HOME/share-o-tron}"
SERVICE_USER="$(whoami)"
NODE_VERSION="18"
PORT="${PORT:-3000}"
GUI_PORT="${GUI_PORT:-8080}"

print_header() {
    echo ""
    echo -e "${BLUE}═══════════════════════════════════════════════════${NC}"
    echo -e "${BLUE}  $1${NC}"
    echo -e "${BLUE}═══════════════════════════════════════════════════${NC}"
    echo ""
}

print_step() {
    echo -e "${YELLOW}➜ $1${NC}"
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_info() {
    echo -e "${CYAN}ℹ $1${NC}"
}

print_warning() {
    echo -e "${PURPLE}⚠ $1${NC}"
}

# Detect OS and package manager
detect_os() {
    if [ -f /etc/os-release ]; then
        . /etc/os-release
        OS=$NAME
        VER=$VERSION_ID
    elif type lsb_release >/dev/null 2>&1; then
        OS=$(lsb_release -si)
        VER=$(lsb_release -sr)
    else
        OS=$(uname -s)
        VER=$(uname -r)
    fi
    
    print_info "Detected OS: $OS $VER"
}

# Check if we're on a supported system
check_system() {
    print_step "Checking system compatibility..."
    
    if [[ "$OSTYPE" != "linux-gnu"* ]]; then
        print_error "This installer is designed for Linux systems"
        exit 1
    fi
    
    detect_os
    
    # Check for GUI environment
    if [ -z "${DISPLAY:-}" ] && [ -z "${WAYLAND_DISPLAY:-}" ]; then
        print_warning "No GUI environment detected. Desktop icons will be created but may not be visible."
    else
        print_success "GUI environment detected"
    fi
    
    print_success "System compatibility check passed"
}

# Install system dependencies
install_dependencies() {
    print_step "Installing system dependencies..."
    
    if command -v apt-get &> /dev/null; then
        print_info "Using APT package manager..."
        sudo apt-get update
        sudo apt-get install -y curl wget git python3 python3-pip build-essential
        
        # Install desktop utilities for Kubuntu/KDE
        if command -v kdesudo &> /dev/null || [ "$XDG_CURRENT_DESKTOP" = "KDE" ]; then
            print_info "Detected KDE environment, installing KDE utilities..."
            sudo apt-get install -y kde-cli-tools || true
        fi
        
    elif command -v yum &> /dev/null; then
        print_info "Using YUM package manager..."
        sudo yum update -y
        sudo yum install -y curl wget git python3 python3-pip gcc gcc-c++ make
        
    elif command -v dnf &> /dev/null; then
        print_info "Using DNF package manager..."
        sudo dnf update -y
        sudo dnf install -y curl wget git python3 python3-pip gcc gcc-c++ make
        
    else
        print_error "Unsupported package manager. Please install dependencies manually:"
        echo "- curl, wget, git, python3, build tools"
        exit 1
    fi
    
    print_success "System dependencies installed"
}

# Install Node.js
install_nodejs() {
    print_step "Installing Node.js..."
    
    if command -v node &> /dev/null; then
        local node_version=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
        if [ "$node_version" -ge 16 ]; then
            print_success "Node.js $node_version already installed"
            return
        fi
    fi
    
    print_info "Installing Node.js $NODE_VERSION..."
    curl -fsSL https://deb.nodesource.com/setup_${NODE_VERSION}.x | sudo -E bash -
    sudo apt-get install -y nodejs
    
    print_success "Node.js $(node --version) installed"
}

# Create installation directory and copy files
setup_installation() {
    print_step "Setting up installation directory..."
    
    # Create installation directory
    mkdir -p "$INSTALL_DIR"
    
    # Copy all files to installation directory
    print_info "Copying application files to $INSTALL_DIR..."
    
    # Core application files
    cp -f "$SCRIPT_DIR/package.json" "$INSTALL_DIR/"
    cp -f "$SCRIPT_DIR/server.js" "$INSTALL_DIR/"
    cp -f "$SCRIPT_DIR/config.js" "$INSTALL_DIR/"
    cp -f "$SCRIPT_DIR/auth.js" "$INSTALL_DIR/"
    cp -f "$SCRIPT_DIR/git-manager.js" "$INSTALL_DIR/"
    cp -f "$SCRIPT_DIR/maintenance.sh" "$INSTALL_DIR/"
    
    # Web interface
    cp -rf "$SCRIPT_DIR/public" "$INSTALL_DIR/"
    
    # CLI and GUI tools
    cp -f "$SCRIPT_DIR/sot-git" "$INSTALL_DIR/"
    cp -f "$SCRIPT_DIR/sot-git-gui" "$INSTALL_DIR/"
    cp -f "$SCRIPT_DIR/sot-git-gui.html" "$INSTALL_DIR/"
    cp -f "$SCRIPT_DIR/sot-git-bridge.py" "$INSTALL_DIR/"
    
    # Scripts
    cp -f "$SCRIPT_DIR/start_server.sh" "$INSTALL_DIR/"
    cp -f "$SCRIPT_DIR/stop_server.sh" "$INSTALL_DIR/"
    
    # Documentation
    cp -f "$SCRIPT_DIR"/*.md "$INSTALL_DIR/" 2>/dev/null || true
    
    # Make scripts executable
    chmod +x "$INSTALL_DIR"/*.sh "$INSTALL_DIR/sot-git"* "$INSTALL_DIR/maintenance.sh"
    
    print_success "Files copied to installation directory"
}

# Install Node.js dependencies
install_app_dependencies() {
    print_step "Installing application dependencies..."
    
    cd "$INSTALL_DIR"
    npm install --production
    
    print_success "Application dependencies installed"
}

# Install CLI tools globally
install_cli_tools() {
    print_step "Installing CLI tools globally..."
    
    # Create symlinks in /usr/local/bin for global access
    sudo ln -sf "$INSTALL_DIR/sot-git" /usr/local/bin/sot-git
    sudo ln -sf "$INSTALL_DIR/sot-git-gui" /usr/local/bin/sot-git-gui
    sudo ln -sf "$INSTALL_DIR/maintenance.sh" /usr/local/bin/shareotron-maintenance
    
    print_success "CLI tools installed globally"
}

# Create systemd service for Share-O-Tron server
create_server_service() {
    print_step "Creating Share-O-Tron server service..."
    
    sudo tee /etc/systemd/system/share-o-tron.service > /dev/null << EOF
[Unit]
Description=Share-O-Tron File Manager and Git Server
After=network.target

[Service]
Type=simple
User=$SERVICE_USER
WorkingDirectory=$INSTALL_DIR
ExecStart=/usr/bin/node $INSTALL_DIR/server.js
ExecReload=/bin/kill -HUP \$MAINPID
Restart=always
RestartSec=10
Environment=PORT=$PORT
Environment=NODE_ENV=production

# Logging
StandardOutput=append:$INSTALL_DIR/share-o-tron.log
StandardError=append:$INSTALL_DIR/share-o-tron.error.log

[Install]
WantedBy=multi-user.target
EOF

    sudo systemctl daemon-reload
    sudo systemctl enable share-o-tron
    
    print_success "Share-O-Tron server service created"
}

# Create systemd service for Git GUI
create_gui_service() {
    print_step "Creating Git GUI service..."
    
    sudo tee /etc/systemd/system/sot-git-gui.service > /dev/null << EOF
[Unit]
Description=Share-O-Tron Git GUI Bridge
After=network.target share-o-tron.service

[Service]
Type=simple
User=$SERVICE_USER
WorkingDirectory=$INSTALL_DIR
ExecStart=/usr/bin/python3 $INSTALL_DIR/sot-git-bridge.py $GUI_PORT --no-browser
Restart=always
RestartSec=10
Environment=DISPLAY=:0

# Logging
StandardOutput=append:$INSTALL_DIR/git-gui.log
StandardError=append:$INSTALL_DIR/git-gui.error.log

[Install]
WantedBy=multi-user.target
EOF

    sudo systemctl daemon-reload
    sudo systemctl enable sot-git-gui
    
    print_success "Git GUI service created"
}

# Create desktop icons
create_desktop_icons() {
    print_step "Creating desktop icons..."
    
    local desktop_dir="$HOME/Desktop"
    local applications_dir="$HOME/.local/share/applications"
    
    # Create directories if they don't exist
    mkdir -p "$desktop_dir"
    mkdir -p "$applications_dir"
    
    # Create Share-O-Tron Server desktop file
    tee "$applications_dir/share-o-tron.desktop" > /dev/null << EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Share-O-Tron Server
Comment=Open Share-O-Tron File Manager
Exec=xdg-open http://localhost:$PORT
Icon=folder-remote
Terminal=false
Categories=Network;FileTransfer;
StartupNotify=true
EOF

    # Create Git GUI desktop file
    tee "$applications_dir/sot-git-gui.desktop" > /dev/null << EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Git Helper GUI
Comment=Share-O-Tron Git Operations GUI
Exec=xdg-open http://localhost:$GUI_PORT
Icon=git
Terminal=false
Categories=Development;RevisionControl;
StartupNotify=true
EOF

    # Create Admin Panel desktop file
    tee "$applications_dir/share-o-tron-admin.desktop" > /dev/null << EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Share-O-Tron Admin
Comment=Share-O-Tron Administration Panel
Exec=xdg-open http://localhost:$PORT/admin.html
Icon=preferences-system
Terminal=false
Categories=System;Settings;
StartupNotify=true
EOF

    # Make desktop files executable
    chmod +x "$applications_dir"/*.desktop
    
    # Copy to desktop for immediate access
    cp "$applications_dir/share-o-tron.desktop" "$desktop_dir/"
    cp "$applications_dir/sot-git-gui.desktop" "$desktop_dir/"
    cp "$applications_dir/share-o-tron-admin.desktop" "$desktop_dir/"
    
    # Make desktop copies executable and trusted
    chmod +x "$desktop_dir"/*.desktop
    
    # For KDE/Plasma, mark as trusted
    if command -v kwriteconfig5 &> /dev/null; then
        kwriteconfig5 --file "$desktop_dir/share-o-tron.desktop" --group "Desktop Entry" --key "X-KDE-Trusted" true
        kwriteconfig5 --file "$desktop_dir/sot-git-gui.desktop" --group "Desktop Entry" --key "X-KDE-Trusted" true
        kwriteconfig5 --file "$desktop_dir/share-o-tron-admin.desktop" --group "Desktop Entry" --key "X-KDE-Trusted" true
    fi
    
    print_success "Desktop icons created"
}

# Configure firewall
configure_firewall() {
    print_step "Configuring firewall..."
    
    # UFW (Ubuntu/Debian)
    if command -v ufw &> /dev/null; then
        print_info "Configuring UFW firewall..."
        sudo ufw allow $PORT/tcp comment "Share-O-Tron Server"
        sudo ufw allow $GUI_PORT/tcp comment "Share-O-Tron Git GUI"
        print_success "UFW rules added"
        
    # firewalld (CentOS/RHEL/Fedora)
    elif command -v firewall-cmd &> /dev/null; then
        print_info "Configuring firewalld..."
        sudo firewall-cmd --permanent --add-port=$PORT/tcp
        sudo firewall-cmd --permanent --add-port=$GUI_PORT/tcp
        sudo firewall-cmd --reload
        print_success "firewalld rules added"
        
    else
        print_warning "No supported firewall found. You may need to manually open ports $PORT and $GUI_PORT"
    fi
}

# Start services
start_services() {
    print_step "Starting services..."
    
    # Start and check Share-O-Tron server
    sudo systemctl start share-o-tron
    sleep 3
    
    if sudo systemctl is-active --quiet share-o-tron; then
        print_success "Share-O-Tron server started successfully"
    else
        print_error "Failed to start Share-O-Tron server"
        sudo systemctl status share-o-tron --no-pager -l
        return 1
    fi
    
    # Start Git GUI service
    sudo systemctl start sot-git-gui
    sleep 2
    
    if sudo systemctl is-active --quiet sot-git-gui; then
        print_success "Git GUI service started successfully"
    else
        print_warning "Git GUI service failed to start automatically"
        print_info "You can start it manually with: sot-git-gui"
    fi
}

# Open browsers automatically
open_browsers() {
    print_step "Opening web interfaces..."
    
    # Wait a moment for services to be fully ready
    sleep 2
    
    # Function to open URL in background
    open_url() {
        local url="$1"
        local name="$2"
        
        if command -v xdg-open &> /dev/null; then
            xdg-open "$url" &>/dev/null &
            print_success "Opened $name"
        elif command -v firefox &> /dev/null; then
            firefox "$url" &>/dev/null &
            print_success "Opened $name in Firefox"
        elif command -v chromium-browser &> /dev/null; then
            chromium-browser "$url" &>/dev/null &
            print_success "Opened $name in Chromium"
        else
            print_warning "Could not auto-open $name. Manual URL: $url"
        fi
    }
    
    # Open main server interface
    open_url "http://localhost:$PORT" "Share-O-Tron Server"
    
    # Small delay between opens
    sleep 1
    
    # Open Git GUI
    open_url "http://localhost:$GUI_PORT" "Git Helper GUI"
    
    print_info "Web interfaces should open automatically in your browser"
}

# Create shared directories
create_shared_dirs() {
    print_step "Creating default shared directories..."
    
    mkdir -p "$HOME/Share-O-Tron/Documents"
    mkdir -p "$HOME/Share-O-Tron/Projects"
    mkdir -p "$HOME/Share-O-Tron/Downloads"
    
    print_success "Default shared directories created"
}

# Main installation function
main() {
    print_header "Share-O-Tron Complete Installation"
    
    echo -e "${CYAN}This installer will set up:${NC}"
    echo "🚀 Share-O-Tron file server"
    echo "🌐 Web administration panel"
    echo "🎨 Git operations GUI"
    echo "💻 Command line tools"
    echo "🖥️ Desktop icons for easy access"
    echo "⚙️ Automatic startup services"
    echo ""
    echo -e "${YELLOW}Installation directory: $INSTALL_DIR${NC}"
    echo -e "${YELLOW}Server port: $PORT${NC}"
    echo -e "${YELLOW}Git GUI port: $GUI_PORT${NC}"
    echo ""
    
    read -p "Continue with installation? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "Installation cancelled."
        exit 0
    fi
    
    # Run installation steps
    check_system
    install_dependencies
    install_nodejs
    setup_installation
    install_app_dependencies
    install_cli_tools
    create_shared_dirs
    create_server_service
    create_gui_service
    configure_firewall
    create_desktop_icons
    start_services
    open_browsers
    
    print_header "Installation Complete! 🎉"
    
    echo -e "${GREEN}✅ Share-O-Tron is now fully installed and running!${NC}"
    echo ""
    echo -e "${BLUE}🌐 Access Points:${NC}"
    echo "   📁 File Manager: http://localhost:$PORT"
    echo "   ⚙️ Admin Panel: http://localhost:$PORT/admin.html"
    echo "   🎨 Git GUI: http://localhost:$GUI_PORT"
    echo ""
    echo -e "${BLUE}🖥️ Desktop Icons:${NC}"
    echo "   📁 Share-O-Tron Server (on your desktop)"
    echo "   🎨 Git Helper GUI (on your desktop)"
    echo "   ⚙️ Share-O-Tron Admin (on your desktop)"
    echo ""
    echo -e "${BLUE}💻 Command Line Tools:${NC}"
    echo "   📂 sot-git - Git operations CLI"
    echo "   🎨 sot-git-gui - Start Git GUI"
    echo "   🔧 shareotron-maintenance - Server maintenance"
    echo ""
    echo -e "${BLUE}🔧 Service Management:${NC}"
    echo "   ▶️ sudo systemctl start share-o-tron"
    echo "   ⏹️ sudo systemctl stop share-o-tron"
    echo "   📊 sudo systemctl status share-o-tron"
    echo ""
    echo -e "${YELLOW}📝 Next Steps:${NC}"
    echo "1. Set your admin password at: http://localhost:$PORT/admin.html"
    echo "2. Configure shared folders in the admin panel"
    echo "3. Use the Git GUI for easy Git operations"
    echo "4. All services will start automatically on boot"
    echo ""
    echo -e "${GREEN}🎊 Enjoy your new Share-O-Tron installation!${NC}"
}

# Handle command line arguments
case "${1:-}" in
    "--help"|"-h")
        echo "Share-O-Tron Complete Installation Script"
        echo ""
        echo "Usage: $0 [options]"
        echo ""
        echo "Environment Variables:"
        echo "  INSTALL_DIR    Installation directory (default: $HOME/share-o-tron)"
        echo "  PORT           Server port (default: 3000)"
        echo "  GUI_PORT       Git GUI port (default: 8080)"
        echo ""
        echo "Example:"
        echo "  INSTALL_DIR=/opt/shareotron PORT=8000 $0"
        echo ""
        exit 0
        ;;
    "")
        # No arguments, proceed with installation
        ;;
    *)
        print_error "Unknown argument: $1"
        echo "Use --help for usage information"
        exit 1
        ;;
esac

# Run main installation
main "$@"