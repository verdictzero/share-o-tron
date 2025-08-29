#!/bin/bash

# Share-O-Tron Complete Package Creation Script
# Creates the ultimate all-in-one package with server, CLI, and both GUIs

set -euo pipefail

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
NC='\033[0m'

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PACKAGE_NAME="share-o-tron-complete"
VERSION=$(grep '"version"' package.json | cut -d'"' -f4 2>/dev/null || echo "1.0.0")
BUILD_DIR="$SCRIPT_DIR/build-complete"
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
    print_step "Preparing complete package build directory..."
    
    if [[ -d "$BUILD_DIR" ]]; then
        rm -rf "$BUILD_DIR"
    fi
    
    mkdir -p "$PACKAGE_DIR"
    print_success "Complete package build directory created"
}

# Copy all application files
copy_all_files() {
    print_step "Copying all application files..."
    
    # Core application files
    cp -f "$SCRIPT_DIR/package.json" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/server.js" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/config.js" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/auth.js" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/git-manager.js" "$PACKAGE_DIR/"
    
    # Web interface
    cp -rf "$SCRIPT_DIR/public" "$PACKAGE_DIR/"
    
    # CLI and GUI tools
    cp -f "$SCRIPT_DIR/sot-git" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/sot-git-gui" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/sot-git-gui.html" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/sot-git-bridge.py" "$PACKAGE_DIR/"
    
    # Management scripts
    cp -f "$SCRIPT_DIR/start_server.sh" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/stop_server.sh" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/maintenance.sh" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/install_service.sh" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/uninstall_service.sh" "$PACKAGE_DIR/"
    
    # Complete installer
    cp -f "$SCRIPT_DIR/install-complete.sh" "$PACKAGE_DIR/"
    
    # Documentation
    cp -f "$SCRIPT_DIR"/*.md "$PACKAGE_DIR/" 2>/dev/null || true
    
    # Make scripts executable
    chmod +x "$PACKAGE_DIR"/*.sh "$PACKAGE_DIR/sot-git"* "$PACKAGE_DIR/maintenance.sh"
    
    print_success "All application files copied"
}

# Create the ultimate README
create_complete_readme() {
    print_step "Creating complete package README..."
    
    cat > "$PACKAGE_DIR/README.md" << EOF
# 🚀 Share-O-Tron Complete v$VERSION

**The Ultimate All-in-One File Manager + Git Server + GUI Package**

Perfect for Linux desktops (especially Kubuntu/KDE) - sets up everything automatically!

## ✨ What You Get

### 🌟 **Complete Solution in One Package**
- 📁 **Web File Manager** - Upload, download, organize files
- 🔄 **Git Server** - Full Git integration with web terminal
- 🎨 **Super Easy Git GUI** - Perfect for art majors and non-technical users
- ⚙️ **Admin Panel** - Server configuration and maintenance
- 🖥️ **Desktop Icons** - Click to access everything
- 🚀 **Auto-Startup** - Everything starts on boot
- 💻 **CLI Tools** - For power users

### 🎯 **Designed For Everyone**
- **Art Majors**: Beautiful GUI with big friendly buttons
- **Developers**: Full CLI access and Git integration
- **Teams**: Secure sharing with individual folder passwords
- **Home Labs**: Perfect for personal file and Git server

## 🚀 **One-Command Install**

\`\`\`bash
# Extract the package
tar -xzf share-o-tron-complete-v$VERSION.tar.gz
cd share-o-tron-complete

# Run the complete installer
./install-complete.sh
\`\`\`

**That's it!** The installer will:
- ✅ Install all dependencies (Node.js, Git, Python3)
- ✅ Set up the file server and Git server  
- ✅ Create beautiful desktop icons
- ✅ Configure auto-startup services
- ✅ Open both GUIs in your browser automatically
- ✅ Configure firewall rules

## 🖥️ **Desktop Experience**

After installation, you'll have **3 desktop icons**:

### 📁 **Share-O-Tron Server**
- File manager with drag & drop
- Network file sharing
- Auto-refresh interface
- Folder upload support

### 🎨 **Git Helper GUI** 
- **Perfect for non-technical users!**
- Click-to-connect to server
- Visual project selection
- Big friendly buttons:
  - 📊 **Check Status** - See what changed
  - ⬇️ **Get Latest** - Download updates  
  - ⬆️ **Share Changes** - Upload your work
  - 📜 **View History** - See past changes

### ⚙️ **Share-O-Tron Admin**
- Set admin password
- Configure shared folders
- Server maintenance tools
- User management

## 🌐 **Access Points**

After installation:
- **File Manager**: http://localhost:3000
- **Git GUI**: http://localhost:8080  
- **Admin Panel**: http://localhost:3000/admin.html

## 💻 **Command Line Tools**

Installed globally for power users:
\`\`\`bash
sot-git                    # Git operations CLI
sot-git-gui               # Start Git GUI
shareotron-maintenance    # Server maintenance
\`\`\`

## 🔧 **Service Management**

\`\`\`bash
# Control the server
sudo systemctl start share-o-tron
sudo systemctl stop share-o-tron
sudo systemctl status share-o-tron

# Control the Git GUI
sudo systemctl start sot-git-gui
sudo systemctl stop sot-git-gui
\`\`\`

## 🎯 **Perfect For**

### **Home Users**
- Personal file server accessible from any device
- Git repositories for documents and projects
- Simple GUI for non-technical family members

### **Development Teams**
- Shared code repositories with web interface
- Remote Git operations from any machine
- Both GUI and CLI access for different skill levels

### **Educational Environment**
- Easy file sharing for assignments
- Git version control made simple
- Perfect for art and design students

### **Small Business**
- Document management with access control
- Project file sharing and backup
- Version control for important documents

## 🛡️ **Security Features**

- 🔐 JWT-based authentication
- 🔒 Individual folder passwords
- 🛡️ Path traversal protection
- 🚫 Admin-only system access
- ⏱️ Session timeout management

## 📋 **System Requirements**

- **OS**: Linux (Ubuntu, Debian, CentOS, Fedora)
- **Desktop**: Any (optimized for KDE/Plasma)
- **RAM**: 1GB minimum, 2GB recommended
- **Storage**: 200MB for app + space for shared files
- **Network**: Ports 3000 and 8080

## 🎉 **Quick Start Guide**

1. **Install**: Run \`./install-complete.sh\`
2. **Desktop**: Click the new desktop icons
3. **Admin**: Set password at admin panel
4. **Share**: Configure folders to share
5. **Git**: Use the beautiful Git GUI for version control
6. **Enjoy**: Everything works automatically!

## 🆘 **Support & Troubleshooting**

### **Check Service Status**
\`\`\`bash
sudo systemctl status share-o-tron
sudo systemctl status sot-git-gui
\`\`\`

### **View Logs**
\`\`\`bash
tail -f ~/share-o-tron/share-o-tron.log
tail -f ~/share-o-tron/git-gui.log
\`\`\`

### **Restart Everything**
\`\`\`bash
sudo systemctl restart share-o-tron
sudo systemctl restart sot-git-gui
\`\`\`

### **Firewall Issues**
\`\`\`bash
sudo ufw allow 3000
sudo ufw allow 8080
\`\`\`

## 🌟 **Why Choose Share-O-Tron Complete?**

- **🎯 Everything Just Works** - One install, everything configured
- **🎨 Art-Major Friendly** - Beautiful, intuitive interfaces  
- **💻 Developer Powerful** - Full CLI and API access
- **🏠 Home-Lab Perfect** - Ideal for personal/family use
- **🔒 Enterprise Ready** - Security and authentication built-in
- **🖥️ Desktop Native** - Feels like a native Linux application

---

**Share-O-Tron Complete v$VERSION** - Your files, your Git repos, your way! 🎉

*Built with ❤️ for the Linux desktop community*
EOF
    
    print_success "Complete package README created"
}

# Create installation manifest
create_complete_manifest() {
    print_step "Creating complete package manifest..."
    
    cat > "$PACKAGE_DIR/MANIFEST.txt" << EOF
Share-O-Tron Complete v$VERSION - File Manifest
Generated on $(date)

COMPLETE PACKAGE - SERVER + CLI + GUI + DESKTOP INTEGRATION

SERVER COMPONENTS:
- package.json          Node.js package configuration
- server.js             Main application server
- config.js             Configuration management
- auth.js               Authentication system
- git-manager.js        Git operations manager
- public/               Web interface directory
  - index.html          Main file manager interface
  - admin.html          Administration panel
  - app.js              Frontend JavaScript
  - admin.js            Admin panel JavaScript
  - style.css           Application stylesheet

CLI TOOLS:
- sot-git              Command-line Git bridge tool
- sot-git-gui          GUI launcher script
- sot-git-gui.html     Web-based Git GUI interface
- sot-git-bridge.py    GUI-CLI bridge server

MANAGEMENT SCRIPTS:
- start_server.sh       Start server script
- stop_server.sh        Stop server script
- maintenance.sh        Server maintenance and updates
- install_service.sh    System service installer
- uninstall_service.sh  System service uninstaller

COMPLETE INSTALLER:
- install-complete.sh   Ultimate one-command installer

DOCUMENTATION:
- README.md             Complete package overview
- INSTALLATION.md       Detailed installation guide (if present)
- CLI_USAGE.md         CLI tool documentation (if present)
- MANIFEST.txt         This file list

INSTALLATION FEATURES:
✅ Automatic dependency installation (Node.js, Git, Python3)
✅ Web server setup on port 3000
✅ Git GUI server setup on port 8080
✅ Desktop icons for KDE/Plasma
✅ Systemd services for auto-startup
✅ Firewall configuration
✅ Browser auto-opening
✅ Global CLI tool installation

TARGET SYSTEMS:
- Ubuntu/Debian (primary)
- CentOS/RHEL/Fedora (supported)
- KDE/Plasma desktop (optimized)
- Any Linux desktop (compatible)

NETWORK PORTS:
- 3000: Share-O-Tron web server
- 8080: Git GUI bridge server

USER EXPERIENCE:
- Desktop icons for immediate access
- Auto-startup on system boot
- Web interfaces open automatically
- No technical knowledge required
- Power user CLI tools available

INSTALLATION:
Run './install-complete.sh' for complete automated setup.
Requires sudo access for system service installation.
EOF
    
    print_success "Complete package manifest created"
}

# Create checksums
create_complete_checksums() {
    print_step "Creating complete package checksums..."
    
    cd "$PACKAGE_DIR"
    find . -type f -exec sha256sum {} \; | sort > SHA256SUMS
    cd "$SCRIPT_DIR"
    
    print_success "Complete package checksums created"
}

# Create distribution packages
create_complete_packages() {
    print_step "Creating complete distribution packages..."
    
    cd "$BUILD_DIR"
    
    # Create tar.gz
    tar -czf "${PACKAGE_NAME}-v${VERSION}.tar.gz" "$PACKAGE_NAME"
    print_success "Created ${PACKAGE_NAME}-v${VERSION}.tar.gz"
    
    # Create zip
    if command -v zip &> /dev/null; then
        zip -r "${PACKAGE_NAME}-v${VERSION}.zip" "$PACKAGE_NAME" >/dev/null 2>&1
        print_success "Created ${PACKAGE_NAME}-v${VERSION}.zip"
    fi
    
    cd "$SCRIPT_DIR"
}

# Create distribution info
create_distribution_info() {
    print_step "Creating distribution information..."
    
    cat > "$BUILD_DIR/DISTRIBUTION_INFO.md" << EOF
# Share-O-Tron Complete v$VERSION Distribution

## 🎯 **The Ultimate Linux Desktop File & Git Server**

This is the **complete all-in-one package** that includes everything you need for a full-featured file and Git server with beautiful desktop integration.

## 📦 **Package Contents**

### **${PACKAGE_NAME}-v${VERSION}.tar.gz** (~$(du -sh "$PACKAGE_DIR" | cut -f1))
- ✅ Complete Share-O-Tron server
- ✅ Web file manager interface
- ✅ Git integration with web terminal  
- ✅ Super-easy Git GUI for non-technical users
- ✅ Admin panel for configuration
- ✅ CLI tools for power users
- ✅ Desktop icons and auto-startup
- ✅ One-command installer

## 🚀 **Installation**

### **One-Line Install**
\`\`\`bash
tar -xzf ${PACKAGE_NAME}-v${VERSION}.tar.gz && cd $PACKAGE_NAME && ./install-complete.sh
\`\`\`

### **What the Installer Does**
1. **Dependencies** - Installs Node.js, Git, Python3
2. **Application** - Sets up server and GUI components
3. **Services** - Creates systemd services for auto-startup
4. **Desktop** - Creates beautiful desktop icons
5. **Network** - Configures firewall rules
6. **Launch** - Opens both GUIs in your browser

## 🖥️ **Desktop Experience**

After installation, users get **3 desktop icons**:

### 📁 **Share-O-Tron Server**
- Web file manager with drag & drop
- Network file sharing across devices
- Auto-refresh interface
- Secure folder protection

### 🎨 **Git Helper GUI**
- **Perfect for art majors and non-technical users**
- Visual project selection
- Big friendly buttons for Git operations
- Real-time results display
- No command line knowledge needed

### ⚙️ **Share-O-Tron Admin**
- Server configuration
- User and folder management
- Maintenance tools
- Security settings

## 🌐 **Network Access**

- **File Manager**: http://localhost:3000
- **Git GUI**: http://localhost:8080  
- **Admin Panel**: http://localhost:3000/admin.html
- **Network sharing**: http://your-ip:3000

## 🎯 **Target Users**

### **Perfect For:**
- **Home Users** - Personal file server
- **Art Students** - Easy Git for creative projects
- **Development Teams** - Shared repositories
- **Small Business** - Document management
- **Home Labs** - Self-hosted file sharing
- **Educational** - Teaching Git concepts

### **Skill Levels:**
- **Beginners** - Beautiful GUI interfaces
- **Intermediate** - Web-based management
- **Advanced** - Full CLI access and APIs

## 📋 **System Requirements**

- **OS**: Linux (Ubuntu 18+, Debian 9+, CentOS 7+, Fedora)
- **Desktop**: Any (optimized for KDE/Plasma)
- **RAM**: 1GB minimum, 2GB recommended
- **Storage**: 200MB app + space for shared files
- **Network**: Ports 3000, 8080
- **Sudo**: Required for system service installation

## 🛡️ **Security & Features**

- 🔐 **JWT Authentication** - Secure token-based access
- 🔒 **Folder Passwords** - Individual folder protection
- 🛡️ **Path Protection** - Prevents directory traversal
- ⏱️ **Session Management** - Automatic timeout
- 🚫 **Admin Only** - Restricted system access
- 🔄 **Auto-Updates** - Built-in maintenance tools

## 📊 **Package Stats**

- **Generated**: $(date)
- **Version**: $VERSION
- **Package Size**: ~$(du -sh "$BUILD_DIR"/*.tar.gz 2>/dev/null | head -1 | cut -f1 || echo "Unknown")
- **Files**: $(find "$PACKAGE_DIR" -type f | wc -l) files
- **Components**: Server + CLI + 2 GUIs + Desktop Integration
- **Install Time**: < 5 minutes
- **Platforms**: Linux x64

## 🎉 **Why This Package?**

### **For Users:**
- **Zero Configuration** - Everything just works
- **Beautiful Interface** - Modern, intuitive design
- **Desktop Native** - Feels like a native app
- **Auto-Startup** - Starts with your computer
- **No Learning Curve** - Designed for everyone

### **For Administrators:**
- **Complete Solution** - Server + client in one package
- **Easy Deployment** - One installer, done
- **Self-Contained** - No external dependencies to manage
- **Service Integration** - Proper systemd services
- **Maintenance Tools** - Built-in update and backup

### **For Developers:**
- **Full API Access** - RESTful APIs for automation
- **CLI Tools** - Complete command-line interface
- **Git Integration** - Native Git operations
- **Extensible** - Open architecture for customization
- **Documented** - Complete API and CLI documentation

## 🆘 **Support**

### **Quick Troubleshooting**
\`\`\`bash
# Check services
sudo systemctl status share-o-tron
sudo systemctl status sot-git-gui

# View logs  
tail -f ~/share-o-tron/*.log

# Restart everything
sudo systemctl restart share-o-tron sot-git-gui
\`\`\`

### **Common Issues**
- **Port conflicts**: Change ports in installer with PORT=8000 ./install-complete.sh
- **Firewall**: Ensure ports 3000 and 8080 are open
- **Permissions**: Installer requires sudo for system services
- **Desktop icons**: May need desktop refresh after install

## 🌟 **Ready to Deploy!**

This package provides everything needed for a complete file and Git server solution with beautiful desktop integration. Perfect for Linux users who want professional file sharing without the complexity.

**Happy sharing! 🚀**

---

*Share-O-Tron Complete v$VERSION - Built for the Linux desktop community*
EOF
    
    print_success "Distribution information created"
}

# Main package creation function
main() {
    print_header "Share-O-Tron Complete Package Creation"
    
    echo -e "${BLUE}Creating the ultimate all-in-one package v$VERSION${NC}"
    echo -e "${PURPLE}This package includes everything: server, CLI, both GUIs, and desktop integration${NC}"
    echo ""
    
    prepare_build_dir
    copy_all_files
    create_complete_readme
    create_complete_manifest
    create_complete_checksums
    create_complete_packages
    create_distribution_info
    
    print_header "Complete Package Creation Finished! 🎉"
    
    echo -e "${GREEN}Successfully created complete packages:${NC}"
    echo
    ls -la "$BUILD_DIR"/*.tar.gz "$BUILD_DIR"/*.zip 2>/dev/null || ls -la "$BUILD_DIR"/*.tar.gz
    echo
    
    echo -e "${BLUE}Package Contents:${NC}"
    echo "  📁 Server: Full Share-O-Tron web server"
    echo "  🎨 Git GUI: Beautiful interface for art majors"
    echo "  💻 CLI Tools: Command-line power user tools"
    echo "  🖥️ Desktop Icons: Native Linux desktop integration"
    echo "  🚀 Auto-Startup: Systemd services for boot startup"
    echo "  📚 Documentation: Complete user guides"
    echo
    
    local file_count=$(find "$PACKAGE_DIR" -type f | wc -l)
    local package_size=$(du -sh "$BUILD_DIR"/*.tar.gz 2>/dev/null | head -1 | cut -f1 || echo "Unknown")
    
    echo -e "${BLUE}Complete Package Info:${NC}"
    echo "  📦 Package Name: $PACKAGE_NAME"
    echo "  🏷️  Version: $VERSION"
    echo "  📁 Build Directory: $BUILD_DIR"
    echo "  📊 Package Size: $package_size"
    echo "  📄 File Count: $file_count files"
    echo "  🎯 Target: Linux desktop users (all skill levels)"
    echo
    
    echo -e "${YELLOW}Installation Instructions:${NC}"
    echo "  1. Extract: tar -xzf ${PACKAGE_NAME}-v${VERSION}.tar.gz"
    echo "  2. Enter: cd $PACKAGE_NAME"
    echo "  3. Install: ./install-complete.sh"
    echo "  4. Enjoy: Desktop icons appear automatically!"
    echo
    
    echo -e "${BLUE}Perfect For:${NC}"
    echo "  🎨 Art majors and non-technical users"
    echo "  💻 Developers and power users"
    echo "  🏠 Home labs and personal servers"
    echo "  👥 Teams with mixed technical skills"
    echo "  🏢 Small business file sharing"
    echo
    
    echo -e "${GREEN}Ready for distribution! 🌟${NC}"
}

# Run main function
main "$@"