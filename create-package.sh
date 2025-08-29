#!/bin/bash

# Share-O-Tron Package Creation Script
# Creates a deployable package for distribution

set -euo pipefail

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PACKAGE_NAME="share-o-tron"
VERSION=$(grep '"version"' package.json | cut -d'"' -f4 2>/dev/null || echo "1.0.0")
BUILD_DIR="$SCRIPT_DIR/build"
PACKAGE_DIR="$BUILD_DIR/$PACKAGE_NAME"

print_step() {
    echo -e "${YELLOW}➜ $1${NC}"
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_header() {
    echo ""
    echo -e "${BLUE}═══════════════════════════════════════════════════${NC}"
    echo -e "${BLUE}  $1${NC}"
    echo -e "${BLUE}═══════════════════════════════════════════════════${NC}"
    echo ""
}

# Clean and create build directory
prepare_build_dir() {
    print_step "Preparing build directory..."
    
    if [[ -d "$BUILD_DIR" ]]; then
        rm -rf "$BUILD_DIR"
    fi
    
    mkdir -p "$PACKAGE_DIR"
    print_success "Build directory created"
}

# Copy application files
copy_files() {
    print_step "Copying application files..."
    
    # Core application files
    cp -f "$SCRIPT_DIR/package.json" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/server.js" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/config.js" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/auth.js" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/git-manager.js" "$PACKAGE_DIR/"
    
    # Public web files
    cp -rf "$SCRIPT_DIR/public" "$PACKAGE_DIR/"
    
    # Scripts
    cp -f "$SCRIPT_DIR/start_server.sh" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/stop_server.sh" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/install_service.sh" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/uninstall_service.sh" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/install.sh" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/install-cli.sh" "$PACKAGE_DIR/"
    
    # CLI tool
    cp -f "$SCRIPT_DIR/sot-git" "$PACKAGE_DIR/"
    
    # Documentation
    cp -f "$SCRIPT_DIR/INSTALLATION.md" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/CLI_USAGE.md" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/startup_alternatives.md" "$PACKAGE_DIR/"
    
    # Make scripts executable
    chmod +x "$PACKAGE_DIR"/*.sh
    chmod +x "$PACKAGE_DIR/sot-git"
    
    print_success "Application files copied"
}

# Create README for package
create_readme() {
    print_step "Creating package README..."
    
    cat > "$PACKAGE_DIR/README.md" << EOF
# Share-O-Tron v$VERSION

🚀 **Advanced File Manager with Git Integration**

A powerful web-based file manager that combines file sharing capabilities with integrated Git operations and remote CLI access.

## ✨ Features

- 📁 **Web File Manager**: Upload, download, organize files through web interface
- 🔄 **Git Integration**: Full Git operations with web terminal and remote CLI
- 🌐 **Network Access**: Share files across your LAN
- 🔒 **Security**: Password protection for admin and individual folders
- 📱 **Responsive UI**: Works on desktop, tablet, and mobile
- ⚡ **Auto-Refresh**: Real-time updates with smart pause during operations
- 🗂️ **Folder Upload**: Drag & drop entire folder structures
- 💻 **CLI Bridge**: Remote Git operations from any terminal
- 🎨 **Modern Interface**: Clean, intuitive design with progress indicators

## 🚀 Quick Start

### Automated Installation (Recommended)
\`\`\`bash
./install.sh
\`\`\`

### Manual Installation
1. Ensure Node.js 18+ is installed
2. Run: \`npm install --production\`
3. Start: \`./start_server.sh\`
4. Access: http://localhost:3000

### CLI Tool Setup
\`\`\`bash
# Install CLI tool
./install-cli.sh

# Configure connection
sot-git setup http://localhost:3000 admin_password

# Use from any terminal
sot-git repos
sot-git status my-repo
sot-git pull my-repo
\`\`\`

## 📖 Documentation

- **Installation Guide**: [INSTALLATION.md](INSTALLATION.md)
- **CLI Usage**: [CLI_USAGE.md](CLI_USAGE.md)
- **Service Setup**: [startup_alternatives.md](startup_alternatives.md)

## 🔧 System Requirements

- **OS**: Linux, macOS, Windows (WSL2)
- **Node.js**: 18+ (auto-installed by installer)
- **RAM**: 512MB minimum, 2GB recommended
- **Storage**: 100MB for app, more for shared files
- **Network**: Port 3000 (configurable)

## 🌐 Access Points

After installation:
- **Web Interface**: http://localhost:3000
- **Admin Panel**: http://localhost:3000/admin.html
- **Network Access**: http://your-ip:3000
- **CLI Tool**: \`sot-git help\`

## 🔒 Security Features

- Admin authentication with JWT tokens
- Individual folder password protection
- Path traversal protection
- Secure CLI access with token authentication
- Session management with configurable timeouts

## 🛠️ Service Management

### Using systemd (Linux)
\`\`\`bash
sudo systemctl start share-o-tron
sudo systemctl stop share-o-tron
sudo systemctl status share-o-tron
\`\`\`

### Manual Management
\`\`\`bash
./start_server.sh    # Start server
./stop_server.sh     # Stop server
tail -f share-o-tron.log  # View logs
\`\`\`

## 💡 Use Cases

- **Home Lab**: Centralized file storage with Git repositories
- **Development Teams**: Shared code repositories with web access
- **Remote Work**: Access files and Git repos from anywhere on network
- **Education**: File sharing with version control for assignments
- **Small Business**: Document management with access control

## 🆘 Support

For issues and support:
1. Check [INSTALLATION.md](INSTALLATION.md) troubleshooting section
2. Review log files in installation directory
3. Ensure all dependencies are installed
4. Verify firewall settings allow port 3000

## 📦 What's Included

- \`server.js\` - Main application server
- \`public/\` - Web interface files
- \`sot-git\` - CLI tool for remote Git operations
- \`*.sh\` - Installation and management scripts
- Documentation and configuration files

## 🎉 Getting Started

1. Run \`./install.sh\` for automated setup
2. Access http://localhost:3000
3. Set admin password in admin panel
4. Configure shared folders
5. Install CLI tool on remote machines
6. Start sharing and collaborating!

---

**Share-O-Tron v$VERSION** - Advanced file sharing with Git integration
Built with ❤️ for developers and teams who need powerful file management.
EOF
    
    print_success "Package README created"
}

# Create installation manifest
create_manifest() {
    print_step "Creating installation manifest..."
    
    cat > "$PACKAGE_DIR/MANIFEST.txt" << EOF
Share-O-Tron v$VERSION - File Manifest
Generated on $(date)

CORE FILES:
- package.json          Node.js package configuration
- server.js             Main application server
- config.js             Configuration management
- auth.js               Authentication system
- git-manager.js        Git operations manager

WEB INTERFACE:
- public/index.html     Main web interface
- public/admin.html     Admin panel
- public/app.js         Frontend JavaScript
- public/admin.js       Admin panel JavaScript
- public/style.css      Stylesheet

SCRIPTS:
- install.sh            Automated installation script
- start_server.sh       Start server script
- stop_server.sh        Stop server script
- install_service.sh    System service installer
- uninstall_service.sh  System service uninstaller
- install-cli.sh        CLI tool installer

CLI TOOL:
- sot-git              CLI bridge for remote Git operations

DOCUMENTATION:
- README.md            Package overview and quick start
- INSTALLATION.md      Detailed installation guide
- CLI_USAGE.md         CLI tool usage guide
- startup_alternatives.md  Service configuration options
- MANIFEST.txt         This file list

INSTALLATION:
Run './install.sh' for automated installation or see INSTALLATION.md for manual setup.

SUPPORT:
Check documentation files and log files for troubleshooting.
EOF
    
    print_success "Installation manifest created"
}

# Create checksums
create_checksums() {
    print_step "Creating checksums..."
    
    cd "$PACKAGE_DIR"
    find . -type f -exec sha256sum {} \; | sort > SHA256SUMS
    cd "$SCRIPT_DIR"
    
    print_success "Checksums created"
}

# Create compressed packages
create_packages() {
    print_step "Creating distribution packages..."
    
    cd "$BUILD_DIR"
    
    # Create tar.gz
    tar -czf "${PACKAGE_NAME}-v${VERSION}.tar.gz" "$PACKAGE_NAME"
    print_success "Created ${PACKAGE_NAME}-v${VERSION}.tar.gz"
    
    # Create zip
    if command -v zip &> /dev/null; then
        zip -r "${PACKAGE_NAME}-v${VERSION}.zip" "$PACKAGE_NAME" >/dev/null 2>&1
        print_success "Created ${PACKAGE_NAME}-v${VERSION}.zip"
    else
        print_error "zip not found, skipping zip package"
    fi
    
    cd "$SCRIPT_DIR"
}

# Create installer packages for different platforms
create_platform_packages() {
    print_step "Creating platform-specific packages..."
    
    # Linux package
    local linux_dir="$BUILD_DIR/linux-$PACKAGE_NAME-v$VERSION"
    cp -r "$PACKAGE_DIR" "$linux_dir"
    cat > "$linux_dir/INSTALL_LINUX.txt" << EOF
Share-O-Tron Linux Installation
==============================

Automated Installation:
  ./install.sh

Manual Installation:
  1. Install Node.js: curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
  2. Install Node.js: sudo apt-get install -y nodejs
  3. Install dependencies: npm install --production
  4. Start server: ./start_server.sh

Access: http://localhost:3000
EOF
    
    cd "$BUILD_DIR"
    tar -czf "linux-${PACKAGE_NAME}-v${VERSION}.tar.gz" "linux-$PACKAGE_NAME-v$VERSION"
    
    # macOS package
    local macos_dir="$BUILD_DIR/macos-$PACKAGE_NAME-v$VERSION"
    cp -r "$PACKAGE_DIR" "$macos_dir"
    cat > "$macos_dir/INSTALL_MACOS.txt" << EOF
Share-O-Tron macOS Installation
==============================

Prerequisites:
  Install Homebrew: /bin/bash -c "\$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

Automated Installation:
  ./install.sh

Manual Installation:
  1. Install Node.js: brew install node
  2. Install dependencies: npm install --production
  3. Start server: ./start_server.sh

Access: http://localhost:3000
EOF
    
    tar -czf "macos-${PACKAGE_NAME}-v${VERSION}.tar.gz" "macos-$PACKAGE_NAME-v$VERSION"
    
    cd "$SCRIPT_DIR"
    print_success "Platform packages created"
}

# Generate distribution info
create_distribution_info() {
    print_step "Creating distribution information..."
    
    cat > "$BUILD_DIR/DISTRIBUTION_INFO.md" << EOF
# Share-O-Tron v$VERSION Distribution

## Package Contents

### Main Package
- **${PACKAGE_NAME}-v${VERSION}.tar.gz** - Universal package (Linux/macOS/Windows WSL)
- **${PACKAGE_NAME}-v${VERSION}.zip** - Universal package (Windows friendly)

### Platform-Specific Packages
- **linux-${PACKAGE_NAME}-v${VERSION}.tar.gz** - Linux optimized package
- **macos-${PACKAGE_NAME}-v${VERSION}.tar.gz** - macOS optimized package

## Installation Methods

### Quick Install (Linux/macOS)
\`\`\`bash
curl -fsSL https://raw.githubusercontent.com/user/share-o-tron/main/install.sh | bash
\`\`\`

### Download and Install
\`\`\`bash
wget https://github.com/user/share-o-tron/releases/download/v$VERSION/${PACKAGE_NAME}-v${VERSION}.tar.gz
tar -xzf ${PACKAGE_NAME}-v${VERSION}.tar.gz
cd $PACKAGE_NAME
./install.sh
\`\`\`

### Manual Installation
1. Extract package
2. Install Node.js 18+
3. Run \`npm install --production\`
4. Execute \`./start_server.sh\`

## Package Verification

Verify package integrity using SHA256:
\`\`\`bash
sha256sum -c SHA256SUMS
\`\`\`

## System Requirements

- **Operating System**: Linux, macOS, Windows (WSL2)
- **Node.js**: 18.0.0 or higher
- **Memory**: 512MB minimum, 2GB recommended
- **Storage**: 100MB for application, additional for shared files
- **Network**: Port 3000 (configurable)

## Features

✅ Web-based file manager  
✅ Git integration with web terminal  
✅ Remote CLI tool for Git operations  
✅ Password protection and authentication  
✅ Auto-refresh and real-time updates  
✅ Drag & drop file/folder uploads  
✅ Network file sharing  
✅ Responsive design  

## Distribution Package Details

Generated on: $(date)
Package version: $VERSION
Build system: $(uname -a)
Node.js version: $(node --version 2>/dev/null || echo "Not available")

## Support

For installation help and troubleshooting, see:
- INSTALLATION.md - Detailed installation guide
- README.md - Quick start and overview
- CLI_USAGE.md - CLI tool documentation

## License

See package contents for license information.
EOF
    
    print_success "Distribution information created"
}

# Main package creation function
main() {
    print_header "Share-O-Tron Package Creation"
    
    echo -e "${BLUE}Creating deployable package for Share-O-Tron v$VERSION${NC}"
    echo
    
    prepare_build_dir
    copy_files
    create_readme
    create_manifest
    create_checksums
    create_packages
    create_platform_packages
    create_distribution_info
    
    print_header "Package Creation Complete! 📦"
    
    echo -e "${GREEN}Successfully created distribution packages:${NC}"
    echo
    ls -la "$BUILD_DIR"/*.tar.gz "$BUILD_DIR"/*.zip 2>/dev/null || true
    echo
    
    echo -e "${BLUE}Package Directory Structure:${NC}"
    tree "$PACKAGE_DIR" 2>/dev/null || find "$PACKAGE_DIR" -type f | sort
    echo
    
    echo -e "${BLUE}Distribution Info:${NC}"
    echo "  📦 Package Name: $PACKAGE_NAME"
    echo "  🏷️  Version: $VERSION"
    echo "  📁 Build Directory: $BUILD_DIR"
    echo "  📊 Package Size: $(du -sh "$BUILD_DIR"/*.tar.gz 2>/dev/null | head -1 | cut -f1 || echo "Unknown")"
    echo
    
    echo -e "${YELLOW}Next Steps:${NC}"
    echo "  1. Test installation: cd $BUILD_DIR && tar -xzf ${PACKAGE_NAME}-v${VERSION}.tar.gz"
    echo "  2. Upload to GitHub releases or distribution server"
    echo "  3. Update download links in documentation"
    echo "  4. Announce release to users"
    echo
    
    echo -e "${GREEN}Ready for distribution! 🚀${NC}"
}

# Handle command line arguments
case "${1:-}" in
    "--help"|"-h")
        echo "Share-O-Tron Package Creation Script"
        echo
        echo "Usage: $0 [options]"
        echo
        echo "This script creates deployable packages for Share-O-Tron distribution."
        echo "It generates compressed archives with all necessary files and documentation."
        echo
        exit 0
        ;;
    "")
        # No arguments, proceed with package creation
        ;;
    *)
        print_error "Unknown argument: $1"
        echo "Use --help for usage information"
        exit 1
        ;;
esac

# Run main function
main "$@"