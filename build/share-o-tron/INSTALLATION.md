# Share-O-Tron Installation Guide

A comprehensive installation guide for Share-O-Tron - the advanced file manager with Git integration.

## 🚀 Quick Install (Recommended)

### One-Line Installation
```bash
curl -fsSL https://raw.githubusercontent.com/user/share-o-tron/main/install.sh | bash
```

### Download and Install
```bash
# Download the package
wget https://github.com/user/share-o-tron/releases/latest/download/share-o-tron.tar.gz
tar -xzf share-o-tron.tar.gz
cd share-o-tron

# Run installation
./install.sh
```

### Local Installation
If you have the Share-O-Tron folder:
```bash
cd share-o-tron
./install.sh
```

## 📋 System Requirements

### Minimum Requirements
- **OS**: Linux (Ubuntu 18+, CentOS 7+, Debian 9+), macOS 10.14+, Windows 10 (WSL2)
- **CPU**: 1 core, 1 GHz
- **RAM**: 512 MB
- **Storage**: 100 MB free space
- **Network**: Port 3000 (configurable)

### Recommended Requirements
- **CPU**: 2+ cores
- **RAM**: 2 GB
- **Storage**: 1 GB free space
- **Network**: Gigabit ethernet for large file transfers

### Dependencies (Auto-installed)
- Node.js 18+
- Git
- Python 3
- curl, wget

## 🔧 Installation Options

### Basic Installation
```bash
./install.sh
```

### Custom Installation Directory
```bash
./install.sh --install-dir /opt/shareotron
```

### Custom Port
```bash
./install.sh --port 8080
```

### Environment Variables
```bash
INSTALL_DIR=/srv/shareotron PORT=3001 ./install.sh
```

## 📖 Step-by-Step Manual Installation

If you prefer manual installation or the automated script fails:

### 1. Install System Dependencies

#### Ubuntu/Debian
```bash
sudo apt update
sudo apt install -y curl wget git python3 python3-pip build-essential
```

#### CentOS/RHEL/Fedora
```bash
sudo yum update -y
sudo yum install -y curl wget git python3 python3-pip gcc gcc-c++ make
# OR for newer versions:
sudo dnf install -y curl wget git python3 python3-pip gcc gcc-c++ make
```

#### macOS
```bash
# Install Homebrew if not already installed
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install dependencies
brew install node git python3
```

### 2. Install Node.js
```bash
# Using NodeSource repository (Linux)
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Verify installation
node --version
npm --version
```

### 3. Create Installation Directory
```bash
mkdir -p $HOME/share-o-tron
cd $HOME/share-o-tron
```

### 4. Download and Extract Files
```bash
# If downloading from release
wget https://github.com/user/share-o-tron/releases/latest/download/share-o-tron.tar.gz
tar -xzf share-o-tron.tar.gz --strip-components=1

# OR copy from existing directory
cp -r /path/to/share-o-tron/* .
```

### 5. Install Dependencies
```bash
npm install --production
```

### 6. Create Shared Directory
```bash
mkdir -p $HOME/Share-O-Tron
```

### 7. Make Scripts Executable
```bash
chmod +x *.sh sot-git
```

### 8. Install CLI Tool
```bash
# System-wide (requires sudo)
sudo cp sot-git /usr/local/bin/

# User installation
mkdir -p ~/.local/bin
cp sot-git ~/.local/bin/
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc
source ~/.bashrc
```

### 9. Start the Server
```bash
./start_server.sh
```

## 🛠️ Configuration

### Environment Configuration
Create a `.env` file in the installation directory:
```bash
# Server Configuration
PORT=3000
NODE_ENV=production

# Shared Folders (JSON format)
SHARED_FOLDERS='[{"name": "Documents", "path": "/home/user/Documents"}, {"name": "Projects", "path": "/home/user/Projects"}]'

# Security
JWT_SECRET=your-random-secret-key-here
SESSION_TIMEOUT=3600000

# Git Configuration
GIT_USER_NAME="Share-O-Tron User"
GIT_USER_EMAIL="shareotron@localhost"
```

### Server Configuration
Edit `server.js` to customize:
- Port number
- Shared folder paths
- Security settings
- CORS settings

### systemd Service (Linux)
Create systemd service for automatic startup:
```bash
sudo ./install_service.sh
```

Or manually:
```bash
sudo tee /etc/systemd/system/share-o-tron.service > /dev/null << EOF
[Unit]
Description=Share-O-Tron File Manager
After=network.target

[Service]
Type=simple
User=$(whoami)
WorkingDirectory=$HOME/share-o-tron
ExecStart=/usr/bin/node $HOME/share-o-tron/server.js
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable share-o-tron
sudo systemctl start share-o-tron
```

## 🔐 Security Setup

### 1. First-Time Setup
1. Access `http://localhost:3000/admin.html`
2. Set admin password
3. Configure shared folders
4. Set folder passwords if needed

### 2. Firewall Configuration
```bash
# UFW (Ubuntu)
sudo ufw allow 3000/tcp

# firewalld (CentOS/RHEL)
sudo firewall-cmd --permanent --add-port=3000/tcp
sudo firewall-cmd --reload

# iptables
sudo iptables -A INPUT -p tcp --dport 3000 -j ACCEPT
```

### 3. SSL/HTTPS (Optional)
For production use, consider setting up SSL:
```bash
# Using Let's Encrypt with nginx reverse proxy
sudo apt install nginx certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com
```

Nginx configuration:
```nginx
server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl;
    server_name yourdomain.com;
    
    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
    
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

## 🔧 Troubleshooting

### Common Issues

#### Port Already in Use
```bash
# Find process using port 3000
lsof -i :3000

# Kill process
kill -9 <PID>

# Or use different port
PORT=3001 ./start_server.sh
```

#### Permission Denied
```bash
# Fix file permissions
chmod +x *.sh sot-git

# Fix directory permissions
chmod 755 $HOME/share-o-tron
```

#### Node.js Not Found
```bash
# Check Node.js installation
which node
node --version

# Install Node.js if missing
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs
```

#### Service Won't Start
```bash
# Check logs
sudo journalctl -u share-o-tron -f

# Manual start for debugging
cd $HOME/share-o-tron
node server.js
```

#### CLI Tool Not Working
```bash
# Check if installed
which sot-git

# Check Python3
which python3

# Reinstall CLI tool
sudo cp sot-git /usr/local/bin/
chmod +x /usr/local/bin/sot-git
```

### Log Files
- Server logs: `$INSTALL_DIR/share-o-tron.log`
- Error logs: `$INSTALL_DIR/share-o-tron.error.log`
- Installation log: `/tmp/shareotron-install.log`
- System logs: `sudo journalctl -u share-o-tron`

### Getting Help
1. Check the logs for error messages
2. Ensure all dependencies are installed
3. Verify firewall settings
4. Test with `curl http://localhost:3000`
5. Check GitHub issues for similar problems

## 🚀 Post-Installation

### Access Share-O-Tron
- Web interface: `http://localhost:3000`
- Admin panel: `http://localhost:3000/admin.html`
- Network access: `http://your-ip:3000`

### CLI Tool Setup
```bash
# Setup CLI connection
sot-git setup http://localhost:3000 your_admin_password

# List repositories
sot-git repos

# Test Git operations
sot-git status repo-name
```

### Service Management
```bash
# Start service
sudo systemctl start share-o-tron

# Stop service
sudo systemctl stop share-o-tron

# Check status
sudo systemctl status share-o-tron

# View logs
sudo journalctl -u share-o-tron -f
```

## 🎉 You're Ready!

Share-O-Tron is now installed and ready to use. Enjoy your advanced file manager with Git integration!

For advanced usage and API documentation, see the included documentation files in your installation directory.