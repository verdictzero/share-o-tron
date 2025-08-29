#!/bin/bash

# Share-O-Tron Automated Installation Script
# Installs Share-O-Tron with all features including Git CLI bridge

set -euo pipefail  # Exit on error, undefined vars, pipe failures

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Configuration
INSTALL_DIR="${INSTALL_DIR:-$HOME/share-o-tron}"
SERVICE_NAME="share-o-tron"
PORT="${PORT:-3000}"
NODE_VERSION="18"

# Global variables
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_FILE="/tmp/shareotron-install.log"
OS=""
DISTRO=""
PACKAGE_MANAGER=""

# Logging function
log() {
    echo "$(date '+%Y-%m-%d %H:%M:%S') $1" | tee -a "$LOG_FILE"
}

# Print with color
print_color() {
    local color=$1
    shift
    echo -e "${color}$*${NC}"
}

# Print header
print_header() {
    echo ""
    print_color "$BLUE" "═══════════════════════════════════════════════════"
    print_color "$BLUE" "  $1"
    print_color "$BLUE" "═══════════════════════════════════════════════════"
    echo ""
}

# Print step
print_step() {
    print_color "$YELLOW" "➜ $1"
}

# Print success
print_success() {
    print_color "$GREEN" "✓ $1"
}

# Print error
print_error() {
    print_color "$RED" "✗ $1"
}

# Print warning
print_warning() {
    print_color "$YELLOW" "⚠ $1"
}

# Detect operating system
detect_os() {
    if [[ "$OSTYPE" == "linux-gnu"* ]]; then
        OS="linux"
        if [ -f /etc/debian_version ]; then
            DISTRO="debian"
            PACKAGE_MANAGER="apt"
        elif [ -f /etc/redhat-release ]; then
            DISTRO="redhat"
            PACKAGE_MANAGER="yum"
        elif [ -f /etc/arch-release ]; then
            DISTRO="arch"
            PACKAGE_MANAGER="pacman"
        fi
    elif [[ "$OSTYPE" == "darwin"* ]]; then
        OS="macos"
        PACKAGE_MANAGER="brew"
    elif [[ "$OSTYPE" == "cygwin" || "$OSTYPE" == "msys" ]]; then
        OS="windows"
    fi
    
    log "Detected OS: $OS, Distro: $DISTRO, Package Manager: $PACKAGE_MANAGER"
}

# Check if running as root
check_root() {
    if [[ $EUID -eq 0 ]]; then
        print_warning "Running as root. This is not recommended for security reasons."
        print_warning "Consider running as a regular user instead."
        read -p "Continue anyway? (y/N): " -n 1 -r
        echo
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            exit 1
        fi
    fi
}

# Install system dependencies
install_system_deps() {
    print_step "Installing system dependencies..."
    
    case "$PACKAGE_MANAGER" in
        "apt")
            sudo apt update
            sudo apt install -y curl wget git python3 python3-pip build-essential
            ;;
        "yum")
            sudo yum update -y
            sudo yum install -y curl wget git python3 python3-pip gcc gcc-c++ make
            ;;
        "pacman")
            sudo pacman -Syu --noconfirm
            sudo pacman -S --noconfirm curl wget git python python-pip base-devel
            ;;
        "brew")
            brew update
            brew install curl wget git python3
            ;;
        *)
            print_warning "Unknown package manager. Please install curl, wget, git, and python3 manually."
            ;;
    esac
    
    print_success "System dependencies installed"
}

# Install Node.js
install_nodejs() {
    print_step "Installing Node.js..."
    
    if command -v node &> /dev/null; then
        local node_version=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
        if (( node_version >= NODE_VERSION )); then
            print_success "Node.js $node_version is already installed"
            return
        fi
    fi
    
    # Install Node.js via NodeSource repository
    if [[ "$OS" == "linux" ]]; then
        curl -fsSL https://deb.nodesource.com/setup_${NODE_VERSION}.x | sudo -E bash -
        case "$PACKAGE_MANAGER" in
            "apt")
                sudo apt install -y nodejs
                ;;
            "yum")
                sudo yum install -y nodejs
                ;;
        esac
    elif [[ "$OS" == "macos" ]]; then
        brew install node@${NODE_VERSION}
    fi
    
    print_success "Node.js installed: $(node --version)"
}

# Create installation directory
create_install_dir() {
    print_step "Creating installation directory: $INSTALL_DIR"
    
    if [[ -d "$INSTALL_DIR" ]]; then
        print_warning "Directory $INSTALL_DIR already exists"
        read -p "Remove existing installation? (y/N): " -n 1 -r
        echo
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            rm -rf "$INSTALL_DIR"
        else
            print_error "Installation cancelled"
            exit 1
        fi
    fi
    
    mkdir -p "$INSTALL_DIR"
    print_success "Installation directory created"
}

# Copy application files
copy_application_files() {
    print_step "Copying Share-O-Tron files..."
    
    # Copy all files except node_modules and logs
    rsync -av --exclude 'node_modules' --exclude '*.log' --exclude '.git' "$SCRIPT_DIR/" "$INSTALL_DIR/"
    
    # Make scripts executable
    chmod +x "$INSTALL_DIR"/*.sh
    chmod +x "$INSTALL_DIR/sot-git"
    
    print_success "Application files copied"
}

# Install Node.js dependencies
install_node_deps() {
    print_step "Installing Node.js dependencies..."
    
    cd "$INSTALL_DIR"
    npm install --production
    
    print_success "Node.js dependencies installed"
}

# Create shared directories
create_shared_dirs() {
    print_step "Creating shared directories..."
    
    local share_dir="$HOME/Share-O-Tron"
    mkdir -p "$share_dir"
    
    # Create some example directories
    mkdir -p "$share_dir/Documents"
    mkdir -p "$share_dir/Projects"
    mkdir -p "$share_dir/Media"
    
    # Create a welcome file
    cat > "$share_dir/README.md" << EOF
# Welcome to Share-O-Tron!

This is your default shared folder. You can:

- Upload and download files through the web interface
- Create and manage folders
- Use Git repositories with the integrated terminal
- Access everything remotely via the CLI tool

## Getting Started

1. Access the web interface: http://localhost:3000
2. Admin panel: http://localhost:3000/admin.html
3. Use the CLI tool: sot-git help

Happy sharing! 🚀
EOF
    
    print_success "Shared directories created at $share_dir"
}

# Configure application
configure_application() {
    print_step "Configuring application..."
    
    cd "$INSTALL_DIR"
    
    # Update configuration if needed
    if [[ -f "server.js" ]]; then
        # Update default port if specified
        if [[ "$PORT" != "3000" ]]; then
            sed -i "s/const PORT = 3000;/const PORT = $PORT;/" server.js
        fi
        
        # Update shared folder path
        local share_path="$HOME/Share-O-Tron"
        sed -i "s|'/home/default/Share-O-Tron'|'$share_path'|g" server.js
    fi
    
    print_success "Application configured"
}

# Install CLI tool system-wide
install_cli_tool() {
    print_step "Installing CLI tool..."
    
    if [[ -f "$INSTALL_DIR/sot-git" ]]; then
        # Check if we can install system-wide
        if [[ -w "/usr/local/bin" ]] || sudo -n true 2>/dev/null; then
            sudo cp "$INSTALL_DIR/sot-git" /usr/local/bin/
            print_success "CLI tool installed system-wide: /usr/local/bin/sot-git"
        else
            # Install to user directory
            mkdir -p "$HOME/.local/bin"
            cp "$INSTALL_DIR/sot-git" "$HOME/.local/bin/"
            
            # Add to PATH if not already there
            local shell_rc=""
            if [[ "$SHELL" == *"bash"* ]]; then
                shell_rc="$HOME/.bashrc"
            elif [[ "$SHELL" == *"zsh"* ]]; then
                shell_rc="$HOME/.zshrc"
            fi
            
            if [[ -n "$shell_rc" ]] && ! grep -q "\$HOME/.local/bin" "$shell_rc" 2>/dev/null; then
                echo 'export PATH="$HOME/.local/bin:$PATH"' >> "$shell_rc"
                print_warning "Added ~/.local/bin to PATH in $shell_rc"
                print_warning "Run 'source $shell_rc' or restart your terminal"
            fi
            
            print_success "CLI tool installed to user directory: ~/.local/bin/sot-git"
        fi
    fi
}

# Create systemd service
create_systemd_service() {
    print_step "Creating systemd service..."
    
    if ! command -v systemctl &> /dev/null; then
        print_warning "systemd not available, skipping service creation"
        return
    fi
    
    local service_file="/etc/systemd/system/${SERVICE_NAME}.service"
    local user=$(whoami)
    
    sudo tee "$service_file" > /dev/null << EOF
[Unit]
Description=Share-O-Tron File Manager Service
After=network.target
Wants=network-online.target

[Service]
Type=simple
User=$user
WorkingDirectory=$INSTALL_DIR
ExecStart=$(which node) $INSTALL_DIR/server.js
Restart=always
RestartSec=10
StandardOutput=append:$INSTALL_DIR/share-o-tron.log
StandardError=append:$INSTALL_DIR/share-o-tron.error.log
Environment="NODE_ENV=production"

# Security settings
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF
    
    sudo systemctl daemon-reload
    sudo systemctl enable "$SERVICE_NAME"
    
    print_success "Systemd service created and enabled"
}

# Start service
start_service() {
    print_step "Starting Share-O-Tron service..."
    
    cd "$INSTALL_DIR"
    
    if command -v systemctl &> /dev/null && systemctl is-enabled "$SERVICE_NAME" &>/dev/null; then
        sudo systemctl start "$SERVICE_NAME"
        sleep 3
        
        if systemctl is-active --quiet "$SERVICE_NAME"; then
            print_success "Service started successfully"
        else
            print_error "Failed to start service"
            sudo journalctl -u "$SERVICE_NAME" -n 10
        fi
    else
        print_step "Starting manually..."
        ./start_server.sh
    fi
}

# Setup firewall
setup_firewall() {
    print_step "Configuring firewall..."
    
    if command -v ufw &> /dev/null; then
        sudo ufw allow "$PORT/tcp" comment "Share-O-Tron"
        print_success "UFW firewall rule added for port $PORT"
    elif command -v firewall-cmd &> /dev/null; then
        sudo firewall-cmd --permanent --add-port="$PORT/tcp"
        sudo firewall-cmd --reload
        print_success "Firewalld rule added for port $PORT"
    else
        print_warning "No recognized firewall found. You may need to manually open port $PORT"
    fi
}

# Create desktop integration
create_desktop_integration() {
    print_step "Creating desktop integration..."
    
    if [[ "$OS" == "linux" ]] && [[ -n "${XDG_DATA_HOME:-}" || -n "${HOME:-}" ]]; then
        local desktop_dir="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
        mkdir -p "$desktop_dir"
        
        cat > "$desktop_dir/shareotron.desktop" << EOF
[Desktop Entry]
Name=Share-O-Tron
Comment=Advanced File Manager with Git Integration
Exec=xdg-open http://localhost:$PORT
Icon=folder-remote
Type=Application
Categories=Network;FileManager;
EOF
        
        # CLI desktop entry
        cat > "$desktop_dir/shareotron-cli.desktop" << EOF
[Desktop Entry]
Name=Share-O-Tron CLI
Comment=Git CLI Bridge for Share-O-Tron
Exec=x-terminal-emulator -e sot-git help
Icon=utilities-terminal
Type=Application
Categories=Development;VersionControl;
Terminal=true
EOF
        
        print_success "Desktop integration created"
    fi
}

# Print installation summary
print_summary() {
    local server_ip=$(hostname -I | awk '{print $1}' 2>/dev/null || echo "your-server-ip")
    
    print_header "Installation Complete! 🎉"
    
    print_color "$GREEN" "Share-O-Tron has been successfully installed!"
    echo
    
    print_color "$CYAN" "📁 Installation Directory:"
    echo "   $INSTALL_DIR"
    echo
    
    print_color "$CYAN" "🌐 Access URLs:"
    echo "   Local:      http://localhost:$PORT"
    echo "   Network:    http://$server_ip:$PORT"
    echo "   Admin:      http://localhost:$PORT/admin.html"
    echo
    
    print_color "$CYAN" "🔧 Service Management:"
    if command -v systemctl &> /dev/null; then
        echo "   Start:      sudo systemctl start $SERVICE_NAME"
        echo "   Stop:       sudo systemctl stop $SERVICE_NAME"
        echo "   Restart:    sudo systemctl restart $SERVICE_NAME"
        echo "   Status:     sudo systemctl status $SERVICE_NAME"
        echo "   Logs:       sudo journalctl -u $SERVICE_NAME -f"
    else
        echo "   Start:      cd $INSTALL_DIR && ./start_server.sh"
        echo "   Stop:       cd $INSTALL_DIR && ./stop_server.sh"
        echo "   Logs:       tail -f $INSTALL_DIR/share-o-tron.log"
    fi
    echo
    
    print_color "$CYAN" "💻 CLI Tool Usage:"
    if command -v sot-git &> /dev/null; then
        echo "   Setup:      sot-git setup http://localhost:$PORT admin_password"
    else
        echo "   Setup:      ~/.local/bin/sot-git setup http://localhost:$PORT admin_password"
        echo "   (Add ~/.local/bin to your PATH or restart terminal)"
    fi
    echo "   List repos: sot-git repos"
    echo "   Git ops:    sot-git git repo-name 'status'"
    echo "   Help:       sot-git help"
    echo
    
    print_color "$CYAN" "📂 Shared Folder:"
    echo "   Location:   $HOME/Share-O-Tron"
    echo
    
    print_color "$CYAN" "🔒 Security Notes:"
    echo "   • Set admin password on first login"
    echo "   • Configure folder passwords in admin panel"
    echo "   • Firewall port $PORT has been opened"
    echo
    
    print_color "$CYAN" "📚 Documentation:"
    echo "   • README.md in installation directory"
    echo "   • CLI_USAGE.md for CLI tool documentation"
    echo "   • Web interface has built-in help"
    echo
    
    print_color "$YELLOW" "🚀 Next Steps:"
    echo "   1. Visit http://localhost:$PORT to access the web interface"
    echo "   2. Set up admin password in the admin panel"
    echo "   3. Configure shared folders and permissions"
    echo "   4. Install CLI tool on remote machines for Git access"
    echo
    
    print_color "$GREEN" "Happy sharing with Share-O-Tron! 🎉"
}

# Cleanup on error
cleanup_on_error() {
    print_error "Installation failed!"
    print_color "$YELLOW" "Check the log file: $LOG_FILE"
    print_color "$YELLOW" "You can retry the installation after fixing any issues"
}

# Main installation function
main() {
    # Set up error handling
    trap cleanup_on_error ERR
    
    print_header "Share-O-Tron Automated Installation"
    
    log "Starting Share-O-Tron installation"
    log "Installation directory: $INSTALL_DIR"
    log "Port: $PORT"
    
    print_color "$BLUE" "This script will install Share-O-Tron with all features:"
    echo "  • Advanced file manager with web interface"
    echo "  • Git integration with web terminal"
    echo "  • External CLI tool for remote Git operations"
    echo "  • Auto-refresh and drag-and-drop uploads"
    echo "  • Password protection and authentication"
    echo "  • Systemd service for automatic startup"
    echo
    
    read -p "Continue with installation? (Y/n): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Nn]$ ]]; then
        print_color "$YELLOW" "Installation cancelled"
        exit 0
    fi
    
    # Installation steps
    detect_os
    check_root
    install_system_deps
    install_nodejs
    create_install_dir
    copy_application_files
    install_node_deps
    create_shared_dirs
    configure_application
    install_cli_tool
    create_systemd_service
    start_service
    setup_firewall
    create_desktop_integration
    
    print_summary
    
    log "Installation completed successfully"
}

# Handle command line arguments
case "${1:-}" in
    "--help"|"-h")
        echo "Share-O-Tron Automated Installation Script"
        echo
        echo "Usage: $0 [options]"
        echo
        echo "Options:"
        echo "  --help, -h          Show this help message"
        echo "  --install-dir DIR   Set installation directory (default: ~/share-o-tron)"
        echo "  --port PORT         Set server port (default: 3000)"
        echo
        echo "Environment Variables:"
        echo "  INSTALL_DIR         Installation directory"
        echo "  PORT                Server port"
        echo
        echo "Examples:"
        echo "  $0"
        echo "  $0 --install-dir /opt/shareotron --port 8080"
        echo "  INSTALL_DIR=/srv/shareotron PORT=3001 $0"
        exit 0
        ;;
    "--install-dir")
        INSTALL_DIR="$2"
        shift 2
        ;;
    "--port")
        PORT="$2"
        shift 2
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