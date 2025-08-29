#!/bin/bash

# Share-O-Tron CLI-Only Package Creation Script
# Creates a lightweight client-only package for remote Git operations

set -euo pipefail

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PACKAGE_NAME="sot-git-cli"
VERSION=$(grep '"version"' package.json | cut -d'"' -f4 2>/dev/null || echo "1.0.0")
BUILD_DIR="$SCRIPT_DIR/build-cli"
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
    print_step "Preparing CLI build directory..."
    
    if [[ -d "$BUILD_DIR" ]]; then
        rm -rf "$BUILD_DIR"
    fi
    
    mkdir -p "$PACKAGE_DIR"
    print_success "CLI build directory created"
}

# Copy CLI-only files
copy_cli_files() {
    print_step "Copying CLI tool files..."
    
    # CLI tool
    cp -f "$SCRIPT_DIR/sot-git" "$PACKAGE_DIR/"
    chmod +x "$PACKAGE_DIR/sot-git"
    
    # GUI components
    cp -f "$SCRIPT_DIR/sot-git-gui.html" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/sot-git-bridge.py" "$PACKAGE_DIR/"
    cp -f "$SCRIPT_DIR/sot-git-gui" "$PACKAGE_DIR/"
    chmod +x "$PACKAGE_DIR/sot-git-bridge.py"
    chmod +x "$PACKAGE_DIR/sot-git-gui"
    
    # CLI documentation
    cp -f "$SCRIPT_DIR/CLI_USAGE.md" "$PACKAGE_DIR/"
    
    print_success "CLI files and GUI copied"
}

# Create CLI-specific installer
create_cli_installer() {
    print_step "Creating CLI installer..."
    
    cat > "$PACKAGE_DIR/install-cli.sh" << 'EOF'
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
EOF
    
    chmod +x "$PACKAGE_DIR/install-cli.sh"
    print_success "CLI installer created"
}

# Create CLI-only README
create_cli_readme() {
    print_step "Creating CLI README..."
    
    cat > "$PACKAGE_DIR/README.md" << EOF
# Share-O-Tron CLI Tool v$VERSION

🚀 **Git CLI Bridge for Share-O-Tron Servers**

A lightweight command-line tool with an optional GUI that allows you to perform Git operations on remote Share-O-Tron repositories from any terminal or web browser.

## ✨ What This Package Does

This is the **client-only** version of Share-O-Tron. It installs just the CLI tool (\`sot-git\`) that connects to existing Share-O-Tron servers for remote Git operations.

**Note**: This does NOT install the Share-O-Tron server. You need access to an existing Share-O-Tron server to use this tool.

## 🚀 Quick Install

### Automated Installation
\`\`\`bash
./install-cli.sh
\`\`\`

## 🎨 GUI Interface (Super Easy!)

### For Art Majors and Non-Technical Users
\`\`\`bash
# Start the GUI (opens in your web browser)
sot-git-gui
\`\`\`

The GUI provides:
- 🖱️ **Click-to-connect** server setup
- 📁 **Visual project selection**  
- 🔘 **Big friendly buttons** for Git operations
- 📺 **Real-time results** display
- 🎯 **No command line knowledge needed**

### Manual Installation
\`\`\`bash
# System-wide (requires sudo)
sudo cp sot-git /usr/local/bin/
sudo chmod +x /usr/local/bin/sot-git

# User installation
mkdir -p ~/.local/bin
cp sot-git ~/.local/bin/
chmod +x ~/.local/bin/sot-git
export PATH="\$HOME/.local/bin:\$PATH"
\`\`\`

## 🔧 Setup and Usage

### 1. Connect to Share-O-Tron Server
\`\`\`bash
sot-git setup http://your-shareotron-server:3000 admin_password
\`\`\`

### 2. List Available Repositories
\`\`\`bash
sot-git repos
\`\`\`

### 3. Perform Git Operations
\`\`\`bash
# Quick operations
sot-git status my-repo
sot-git pull my-repo
sot-git push my-repo

# Any git command
sot-git git my-repo "status"
sot-git git my-repo "commit -m 'Update from CLI'"
sot-git git my-repo "log --oneline -5"

# Branch operations
sot-git branch my-repo list
sot-git branch my-repo create new-feature
sot-git branch my-repo switch main
\`\`\`

## 📋 System Requirements

- **OS**: Linux, macOS, Windows (WSL/Git Bash)
- **Dependencies**: curl (required), python3 (recommended)
- **Network**: Access to Share-O-Tron server
- **Authentication**: Admin credentials for the server

## 🌟 Features

✅ **Remote Git Operations** - Full Git command support  
✅ **Secure Authentication** - Token-based security  
✅ **Cross-Platform** - Works on all major operating systems  
✅ **Zero Dependencies** - Only requires curl and optional python3  
✅ **Easy Setup** - One command to connect to server  
✅ **Full Git Support** - Execute any git command remotely  

## 💡 Use Cases

### **Developer Workstation**
Connect your laptop/desktop to a central Share-O-Tron server for Git operations:
\`\`\`bash
sot-git setup http://homelab.local:3000 mypassword
sot-git pull frontend
sot-git git backend "commit -m 'Fix from workstation'"
\`\`\`

### **CI/CD Pipeline**
Integrate with build servers and deployment scripts:
\`\`\`bash
#!/bin/bash
sot-git pull production-repo
sot-git git production-repo "tag v\$(date +%Y%m%d)"
sot-git push production-repo
\`\`\`

### **Remote Development**
Access Git repositories from anywhere on the network:
\`\`\`bash
sot-git git mobile-app "checkout feature-branch"
sot-git git mobile-app "rebase main"
sot-git push mobile-app
\`\`\`

### **Team Collaboration**
Multiple developers can access shared repositories:
\`\`\`bash
# Developer A
sot-git git shared-project "commit -m 'Add user auth'"
sot-git push shared-project

# Developer B  
sot-git pull shared-project
sot-git git shared-project "merge feature-auth"
\`\`\`

## 📖 Complete Command Reference

### **Setup Commands**
- \`sot-git setup <server> <password>\` - Connect to Share-O-Tron server
- \`sot-git config\` - Show current configuration
- \`sot-git repos\` - List available repositories

### **Git Operations**
- \`sot-git git <repo> <command>\` - Execute any git command
- \`sot-git status <repo>\` - Show repository status
- \`sot-git pull <repo>\` - Pull from remote
- \`sot-git push <repo> [branch]\` - Push to remote
- \`sot-git log <repo> [count]\` - Show commit history

### **Branch Management**
- \`sot-git branch <repo> list\` - List branches
- \`sot-git branch <repo> create <name>\` - Create branch
- \`sot-git branch <repo> switch <name>\` - Switch branch

### **File Operations**
- \`sot-git ls <repo>\` - List files
- \`sot-git cat <repo> <file>\` - Show file content

## 🔒 Security

- **Token Authentication**: Secure JWT-based authentication
- **Admin Access**: Requires Share-O-Tron admin credentials
- **Encrypted Communication**: All data transmitted over HTTPS (if configured)
- **Session Management**: Automatic token refresh and expiration

## 🆘 Troubleshooting

### Common Issues

**"Not configured" error:**
\`\`\`bash
sot-git setup http://your-server:3000 your_password
\`\`\`

**"Command not found" error:**
\`\`\`bash
# Add to PATH
export PATH="\$HOME/.local/bin:\$PATH"
# Or run directly
~/.local/bin/sot-git help
\`\`\`

**"Repository not found" error:**
\`\`\`bash
# List available repositories
sot-git repos
# Use exact repository name
\`\`\`

### Configuration Location
- **Config file**: \`~/.shareotron/config\`
- **Contains**: Server URL and authentication token

## 📚 Documentation

For complete documentation, see:
- **CLI_USAGE.md** - Detailed usage guide with examples
- **Share-O-Tron server documentation** - For server setup

## 🎯 Need the Server?

This package only installs the CLI client. To set up a Share-O-Tron server:

1. Download the full Share-O-Tron package
2. Or use the one-line server installer:
   \`\`\`bash
   curl -fsSL https://raw.githubusercontent.com/user/share-o-tron/main/install.sh | bash
   \`\`\`

## 🎉 Get Started

1. Install the CLI tool: \`./install-cli.sh\`
2. Connect to server: \`sot-git setup http://server:3000 password\`  
3. Start using Git: \`sot-git repos\`

**Happy remote Git operations! 🚀**

---

*Share-O-Tron CLI v$VERSION - Connecting developers to their Git repositories*
EOF
    
    print_success "CLI README created"
}

# Create CLI manifest
create_cli_manifest() {
    print_step "Creating CLI manifest..."
    
    cat > "$PACKAGE_DIR/MANIFEST.txt" << EOF
Share-O-Tron CLI Tool v$VERSION - File Manifest
Generated on $(date)

CLI CLIENT FILES:
- sot-git              CLI tool executable
- sot-git-gui          GUI launcher script
- sot-git-gui.html     Web-based GUI interface
- sot-git-bridge.py    GUI-CLI bridge server
- install-cli.sh       CLI and GUI installation script
- README.md            CLI tool overview and quick start
- CLI_USAGE.md         Detailed CLI usage guide
- MANIFEST.txt         This file list

DESCRIPTION:
This is the CLIENT-ONLY version of Share-O-Tron. It contains just the CLI tool
for connecting to existing Share-O-Tron servers to perform remote Git operations.

INSTALLATION:
Run './install-cli.sh' for automated installation.

DEPENDENCIES:
- curl (required)
- python3 (recommended for JSON parsing)

USAGE:
1. sot-git setup http://server:3000 admin_password
2. sot-git repos  
3. sot-git git repo-name "status"

SERVER REQUIREMENT:
This client requires an existing Share-O-Tron server to connect to.
Download the full server package separately if you need to set up a server.
EOF
    
    print_success "CLI manifest created"
}

# Create checksums
create_cli_checksums() {
    print_step "Creating CLI checksums..."
    
    cd "$PACKAGE_DIR"
    find . -type f -exec sha256sum {} \; | sort > SHA256SUMS
    cd "$SCRIPT_DIR"
    
    print_success "CLI checksums created"
}

# Create CLI packages
create_cli_packages() {
    print_step "Creating CLI distribution packages..."
    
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

# Main CLI package creation function
main() {
    print_header "Share-O-Tron CLI-Only Package Creation"
    
    echo -e "${BLUE}Creating lightweight CLI client package v$VERSION${NC}"
    echo -e "${YELLOW}This package contains ONLY the CLI tool for connecting to existing servers${NC}"
    echo ""
    
    prepare_build_dir
    copy_cli_files
    create_cli_installer
    create_cli_readme
    create_cli_manifest
    create_cli_checksums
    create_cli_packages
    
    print_header "CLI Package Creation Complete! 📦"
    
    echo -e "${GREEN}Successfully created CLI-only packages:${NC}"
    echo
    ls -la "$BUILD_DIR"/*.tar.gz "$BUILD_DIR"/*.zip 2>/dev/null || ls -la "$BUILD_DIR"/*.tar.gz
    echo
    
    echo -e "${BLUE}Package Contents:${NC}"
    find "$PACKAGE_DIR" -type f | sort
    echo
    
    local file_size=$(du -sh "$BUILD_DIR"/*.tar.gz 2>/dev/null | head -1 | cut -f1 || echo "Unknown")
    
    echo -e "${BLUE}CLI Package Info:${NC}"
    echo "  📦 Package Name: $PACKAGE_NAME"
    echo "  🏷️  Version: $VERSION"  
    echo "  📁 Build Directory: $BUILD_DIR"
    echo "  📊 Package Size: $file_size"
    echo "  🎯 Purpose: CLI client only (connects to existing servers)"
    echo
    
    echo -e "${YELLOW}Usage Instructions:${NC}"
    echo "  1. Extract: tar -xzf ${PACKAGE_NAME}-v${VERSION}.tar.gz"
    echo "  2. Install: cd $PACKAGE_NAME && ./install-cli.sh"
    echo "  3. Setup: sot-git setup http://server:3000 admin_password"
    echo "  4. Use: sot-git repos"
    echo
    
    echo -e "${BLUE}Distribution Notes:${NC}"
    echo "  • This is the CLIENT-ONLY package"
    echo "  • Users need access to an existing Share-O-Tron server"
    echo "  • Perfect for developers who just need Git CLI access"
    echo "  • Much smaller than the full server package"
    echo
    
    echo -e "${GREEN}CLI package ready for distribution! 🚀${NC}"
}

# Run main function
main "$@"