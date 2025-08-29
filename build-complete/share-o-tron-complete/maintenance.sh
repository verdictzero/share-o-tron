#!/bin/bash

# Share-O-Tron Maintenance and Update Script
# Performs server maintenance, updates, and restarts

set -euo pipefail

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVICE_NAME="share-o-tron"
BACKUP_DIR="$SCRIPT_DIR/backups"
LOG_FILE="$SCRIPT_DIR/maintenance.log"
MAX_BACKUPS=5

# Functions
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
    echo -e "${BLUE}ℹ $1${NC}"
}

print_warning() {
    echo -e "${CYAN}⚠ $1${NC}"
}

print_header() {
    echo ""
    echo -e "${BLUE}═══════════════════════════════════════════════════${NC}"
    echo -e "${BLUE}  $1${NC}"
    echo -e "${BLUE}═══════════════════════════════════════════════════${NC}"
    echo ""
}

log_message() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG_FILE"
}

# Check if running as service or standalone
check_service_status() {
    if systemctl is-active --quiet "$SERVICE_NAME" 2>/dev/null; then
        echo "service"
    elif pgrep -f "node.*server.js" > /dev/null; then
        echo "manual"
    else
        echo "stopped"
    fi
}

# Stop the server
stop_server() {
    local status=$(check_service_status)
    
    print_step "Stopping Share-O-Tron server..."
    
    case "$status" in
        "service")
            print_info "Stopping systemd service..."
            sudo systemctl stop "$SERVICE_NAME"
            sleep 2
            ;;
        "manual")
            print_info "Stopping manual process..."
            pkill -f "node.*server.js" || true
            sleep 2
            ;;
        "stopped")
            print_info "Server is already stopped"
            ;;
    esac
    
    # Force kill any remaining processes
    if pgrep -f "node.*server.js" > /dev/null; then
        print_warning "Force killing remaining processes..."
        pkill -9 -f "node.*server.js" || true
        sleep 1
    fi
    
    # Kill processes using port 3000
    if lsof -ti:3000 > /dev/null 2>&1; then
        print_warning "Killing processes on port 3000..."
        lsof -ti:3000 | xargs kill -9 2>/dev/null || true
        sleep 1
    fi
    
    print_success "Server stopped"
    log_message "Server stopped successfully"
}

# Start the server
start_server() {
    local status=$(check_service_status)
    
    print_step "Starting Share-O-Tron server..."
    
    if systemctl list-unit-files | grep -q "$SERVICE_NAME.service"; then
        print_info "Starting systemd service..."
        sudo systemctl start "$SERVICE_NAME"
        sleep 3
        
        if systemctl is-active --quiet "$SERVICE_NAME"; then
            print_success "Service started successfully"
        else
            print_error "Service failed to start"
            print_info "Checking service logs..."
            sudo journalctl -u "$SERVICE_NAME" --no-pager -n 10
            return 1
        fi
    else
        print_info "Starting server manually..."
        cd "$SCRIPT_DIR"
        ./start_server.sh &
        sleep 3
        
        if pgrep -f "node.*server.js" > /dev/null; then
            print_success "Server started manually"
        else
            print_error "Failed to start server"
            return 1
        fi
    fi
    
    log_message "Server started successfully"
}

# Create backup
create_backup() {
    print_step "Creating backup..."
    
    mkdir -p "$BACKUP_DIR"
    
    local backup_name="shareotron-backup-$(date +%Y%m%d-%H%M%S)"
    local backup_path="$BACKUP_DIR/$backup_name.tar.gz"
    
    # Create backup excluding node_modules and temporary files
    tar -czf "$backup_path" \
        --exclude="node_modules" \
        --exclude="*.log" \
        --exclude="backups" \
        --exclude="build*" \
        --exclude=".git" \
        -C "$(dirname "$SCRIPT_DIR")" \
        "$(basename "$SCRIPT_DIR")" 2>/dev/null
    
    print_success "Backup created: $backup_name.tar.gz"
    log_message "Backup created: $backup_path"
    
    # Clean old backups
    if ls "$BACKUP_DIR"/shareotron-backup-*.tar.gz > /dev/null 2>&1; then
        local backup_count=$(ls "$BACKUP_DIR"/shareotron-backup-*.tar.gz | wc -l)
        if [ "$backup_count" -gt "$MAX_BACKUPS" ]; then
            print_info "Cleaning old backups (keeping $MAX_BACKUPS)..."
            ls -t "$BACKUP_DIR"/shareotron-backup-*.tar.gz | tail -n +$((MAX_BACKUPS + 1)) | xargs rm -f
            print_success "Old backups cleaned"
        fi
    fi
}

# Update dependencies
update_dependencies() {
    print_step "Updating Node.js dependencies..."
    
    cd "$SCRIPT_DIR"
    
    # Check if package.json exists
    if [ ! -f "package.json" ]; then
        print_error "package.json not found"
        return 1
    fi
    
    # Update npm if needed
    print_info "Checking npm version..."
    npm install -g npm@latest 2>/dev/null || print_warning "Could not update npm (permission denied)"
    
    # Clear npm cache
    print_info "Clearing npm cache..."
    npm cache clean --force
    
    # Remove node_modules and package-lock.json for fresh install
    if [ -d "node_modules" ]; then
        print_info "Removing old node_modules..."
        rm -rf node_modules
    fi
    
    if [ -f "package-lock.json" ]; then
        print_info "Removing old package-lock.json..."
        rm -f package-lock.json
    fi
    
    # Install dependencies
    print_info "Installing dependencies..."
    npm install --production
    
    print_success "Dependencies updated"
    log_message "Dependencies updated successfully"
}

# Update system packages
update_system() {
    print_step "Updating system packages..."
    
    if command -v apt-get &> /dev/null; then
        print_info "Updating APT packages..."
        sudo apt-get update && sudo apt-get upgrade -y
    elif command -v yum &> /dev/null; then
        print_info "Updating YUM packages..."
        sudo yum update -y
    elif command -v dnf &> /dev/null; then
        print_info "Updating DNF packages..."
        sudo dnf update -y
    elif command -v brew &> /dev/null; then
        print_info "Updating Homebrew packages..."
        brew update && brew upgrade
    else
        print_warning "No supported package manager found"
        return 0
    fi
    
    print_success "System packages updated"
    log_message "System packages updated"
}

# Check server health
check_health() {
    print_step "Checking server health..."
    
    local max_attempts=10
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        if curl -s http://localhost:3000 > /dev/null 2>&1; then
            print_success "Server is responding on port 3000"
            log_message "Server health check passed"
            return 0
        fi
        
        print_info "Attempt $attempt/$max_attempts - waiting for server..."
        sleep 2
        ((attempt++))
    done
    
    print_error "Server health check failed"
    log_message "Server health check failed"
    return 1
}

# Clean temporary files
cleanup_temp_files() {
    print_step "Cleaning temporary files..."
    
    cd "$SCRIPT_DIR"
    
    # Remove log files older than 30 days
    find . -name "*.log" -type f -mtime +30 -delete 2>/dev/null || true
    
    # Remove temporary files
    rm -f *.tmp 2>/dev/null || true
    rm -rf /tmp/shareotron-* 2>/dev/null || true
    
    # Clean npm cache
    npm cache clean --force 2>/dev/null || true
    
    print_success "Temporary files cleaned"
    log_message "Temporary files cleaned"
}

# Display server info
show_server_info() {
    print_header "Server Information"
    
    echo -e "${BLUE}Installation Directory:${NC} $SCRIPT_DIR"
    echo -e "${BLUE}Service Status:${NC} $(check_service_status)"
    echo -e "${BLUE}Node.js Version:${NC} $(node --version 2>/dev/null || echo 'Not found')"
    echo -e "${BLUE}NPM Version:${NC} $(npm --version 2>/dev/null || echo 'Not found')"
    echo -e "${BLUE}Git Version:${NC} $(git --version 2>/dev/null || echo 'Not found')"
    echo -e "${BLUE}Python Version:${NC} $(python3 --version 2>/dev/null || echo 'Not found')"
    
    if [ -f "package.json" ]; then
        echo -e "${BLUE}App Version:${NC} $(grep '"version"' package.json | cut -d'"' -f4)"
    fi
    
    echo -e "${BLUE}Last Maintenance:${NC} $(tail -1 "$LOG_FILE" 2>/dev/null | cut -d']' -f1 | tr -d '[' || echo 'Never')"
    
    # Check if port 3000 is in use
    if lsof -i :3000 > /dev/null 2>&1; then
        echo -e "${BLUE}Port 3000:${NC} ${GREEN}In use${NC}"
    else
        echo -e "${BLUE}Port 3000:${NC} ${RED}Available${NC}"
    fi
    
    # Disk usage
    echo -e "${BLUE}Disk Usage:${NC} $(du -sh "$SCRIPT_DIR" 2>/dev/null | cut -f1)"
    
    echo ""
}

# Main maintenance function
run_maintenance() {
    local quick_mode=false
    local update_system_flag=false
    
    # Parse arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --quick|-q)
                quick_mode=true
                shift
                ;;
            --update-system|-s)
                update_system_flag=true
                shift
                ;;
            *)
                shift
                ;;
        esac
    done
    
    print_header "Share-O-Tron Maintenance $(date)"
    log_message "Starting maintenance - Quick: $quick_mode, Update System: $update_system_flag"
    
    # Stop server
    stop_server
    
    if [ "$quick_mode" = false ]; then
        # Full maintenance
        create_backup
        
        if [ "$update_system_flag" = true ]; then
            update_system
        fi
        
        update_dependencies
        cleanup_temp_files
    fi
    
    # Start server
    start_server
    
    # Health check
    check_health
    
    print_header "Maintenance Complete!"
    print_success "Share-O-Tron maintenance completed successfully"
    log_message "Maintenance completed successfully"
    
    show_server_info
    
    print_info "Access your server at: http://localhost:3000"
    print_info "Admin panel at: http://localhost:3000/admin.html"
}

# Show usage
show_usage() {
    echo "Share-O-Tron Maintenance Script"
    echo ""
    echo "Usage: $0 [COMMAND] [OPTIONS]"
    echo ""
    echo "Commands:"
    echo "  maintenance, main     Run full maintenance (default)"
    echo "  quick                 Quick restart without updates"
    echo "  restart               Restart server only"
    echo "  stop                  Stop server"
    echo "  start                 Start server"
    echo "  status                Show server status"
    echo "  backup                Create backup only"
    echo "  update                Update dependencies only"
    echo "  health                Check server health"
    echo "  info                  Show server information"
    echo "  logs                  Show recent logs"
    echo "  help                  Show this help"
    echo ""
    echo "Options:"
    echo "  --quick, -q           Quick mode (no backups or updates)"
    echo "  --update-system, -s   Also update system packages"
    echo ""
    echo "Examples:"
    echo "  $0                    # Full maintenance"
    echo "  $0 quick              # Quick restart"
    echo "  $0 restart            # Just restart server"
    echo "  $0 maintenance -s     # Full maintenance + system updates"
    echo ""
}

# Parse main command
case "${1:-maintenance}" in
    "maintenance"|"main"|"")
        shift
        run_maintenance "$@"
        ;;
    "quick")
        shift
        run_maintenance --quick "$@"
        ;;
    "restart")
        print_header "Restarting Share-O-Tron"
        stop_server
        start_server
        check_health
        print_success "Server restarted successfully"
        ;;
    "stop")
        stop_server
        ;;
    "start")
        start_server
        check_health
        ;;
    "status")
        print_header "Server Status"
        local status=$(check_service_status)
        echo -e "Status: ${BLUE}$status${NC}"
        if [ "$status" != "stopped" ]; then
            check_health
        fi
        ;;
    "backup")
        create_backup
        ;;
    "update")
        print_header "Updating Dependencies"
        update_dependencies
        print_success "Update completed"
        ;;
    "health")
        check_health
        ;;
    "info")
        show_server_info
        ;;
    "logs")
        print_header "Recent Logs"
        if [ -f "$LOG_FILE" ]; then
            tail -20 "$LOG_FILE"
        else
            print_info "No maintenance logs found"
        fi
        echo ""
        if systemctl list-unit-files | grep -q "$SERVICE_NAME.service"; then
            print_info "Recent service logs:"
            sudo journalctl -u "$SERVICE_NAME" --no-pager -n 10
        fi
        ;;
    "help"|"--help"|"-h")
        show_usage
        ;;
    *)
        print_error "Unknown command: $1"
        echo ""
        show_usage
        exit 1
        ;;
esac