# Share-O-Tron v1.0.0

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
```bash
./install.sh
```

### Manual Installation
1. Ensure Node.js 18+ is installed
2. Run: `npm install --production`
3. Start: `./start_server.sh`
4. Access: http://localhost:3000

### CLI Tool Setup
```bash
# Install CLI tool
./install-cli.sh

# Configure connection
sot-git setup http://localhost:3000 admin_password

# Use from any terminal
sot-git repos
sot-git status my-repo
sot-git pull my-repo
```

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
- **CLI Tool**: `sot-git help`

## 🔒 Security Features

- Admin authentication with JWT tokens
- Individual folder password protection
- Path traversal protection
- Secure CLI access with token authentication
- Session management with configurable timeouts

## 🛠️ Service Management

### Using systemd (Linux)
```bash
sudo systemctl start share-o-tron
sudo systemctl stop share-o-tron
sudo systemctl status share-o-tron
```

### Manual Management
```bash
./start_server.sh    # Start server
./stop_server.sh     # Stop server
tail -f share-o-tron.log  # View logs
```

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

- `server.js` - Main application server
- `public/` - Web interface files
- `sot-git` - CLI tool for remote Git operations
- `*.sh` - Installation and management scripts
- Documentation and configuration files

## 🎉 Getting Started

1. Run `./install.sh` for automated setup
2. Access http://localhost:3000
3. Set admin password in admin panel
4. Configure shared folders
5. Install CLI tool on remote machines
6. Start sharing and collaborating!

---

**Share-O-Tron v1.0.0** - Advanced file sharing with Git integration
Built with ❤️ for developers and teams who need powerful file management.
