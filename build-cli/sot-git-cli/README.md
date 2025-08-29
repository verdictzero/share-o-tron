# Share-O-Tron CLI Tool v1.0.0

🚀 **Git CLI Bridge for Share-O-Tron Servers**

A lightweight command-line tool with an optional GUI that allows you to perform Git operations on remote Share-O-Tron repositories from any terminal or web browser.

## ✨ What This Package Does

This is the **client-only** version of Share-O-Tron. It installs just the CLI tool (`sot-git`) that connects to existing Share-O-Tron servers for remote Git operations.

**Note**: This does NOT install the Share-O-Tron server. You need access to an existing Share-O-Tron server to use this tool.

## 🚀 Quick Install

### Automated Installation
```bash
./install-cli.sh
```

## 🎨 GUI Interface (Super Easy!)

### For Art Majors and Non-Technical Users
```bash
# Start the GUI (opens in your web browser)
sot-git-gui
```

The GUI provides:
- 🖱️ **Click-to-connect** server setup
- 📁 **Visual project selection**  
- 🔘 **Big friendly buttons** for Git operations
- 📺 **Real-time results** display
- 🎯 **No command line knowledge needed**

### Manual Installation
```bash
# System-wide (requires sudo)
sudo cp sot-git /usr/local/bin/
sudo chmod +x /usr/local/bin/sot-git

# User installation
mkdir -p ~/.local/bin
cp sot-git ~/.local/bin/
chmod +x ~/.local/bin/sot-git
export PATH="$HOME/.local/bin:$PATH"
```

## 🔧 Setup and Usage

### 1. Connect to Share-O-Tron Server
```bash
sot-git setup http://your-shareotron-server:3000 admin_password
```

### 2. List Available Repositories
```bash
sot-git repos
```

### 3. Perform Git Operations
```bash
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
```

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
```bash
sot-git setup http://homelab.local:3000 mypassword
sot-git pull frontend
sot-git git backend "commit -m 'Fix from workstation'"
```

### **CI/CD Pipeline**
Integrate with build servers and deployment scripts:
```bash
#!/bin/bash
sot-git pull production-repo
sot-git git production-repo "tag v$(date +%Y%m%d)"
sot-git push production-repo
```

### **Remote Development**
Access Git repositories from anywhere on the network:
```bash
sot-git git mobile-app "checkout feature-branch"
sot-git git mobile-app "rebase main"
sot-git push mobile-app
```

### **Team Collaboration**
Multiple developers can access shared repositories:
```bash
# Developer A
sot-git git shared-project "commit -m 'Add user auth'"
sot-git push shared-project

# Developer B  
sot-git pull shared-project
sot-git git shared-project "merge feature-auth"
```

## 📖 Complete Command Reference

### **Setup Commands**
- `sot-git setup <server> <password>` - Connect to Share-O-Tron server
- `sot-git config` - Show current configuration
- `sot-git repos` - List available repositories

### **Git Operations**
- `sot-git git <repo> <command>` - Execute any git command
- `sot-git status <repo>` - Show repository status
- `sot-git pull <repo>` - Pull from remote
- `sot-git push <repo> [branch]` - Push to remote
- `sot-git log <repo> [count]` - Show commit history

### **Branch Management**
- `sot-git branch <repo> list` - List branches
- `sot-git branch <repo> create <name>` - Create branch
- `sot-git branch <repo> switch <name>` - Switch branch

### **File Operations**
- `sot-git ls <repo>` - List files
- `sot-git cat <repo> <file>` - Show file content

## 🔒 Security

- **Token Authentication**: Secure JWT-based authentication
- **Admin Access**: Requires Share-O-Tron admin credentials
- **Encrypted Communication**: All data transmitted over HTTPS (if configured)
- **Session Management**: Automatic token refresh and expiration

## 🆘 Troubleshooting

### Common Issues

**"Not configured" error:**
```bash
sot-git setup http://your-server:3000 your_password
```

**"Command not found" error:**
```bash
# Add to PATH
export PATH="$HOME/.local/bin:$PATH"
# Or run directly
~/.local/bin/sot-git help
```

**"Repository not found" error:**
```bash
# List available repositories
sot-git repos
# Use exact repository name
```

### Configuration Location
- **Config file**: `~/.shareotron/config`
- **Contains**: Server URL and authentication token

## 📚 Documentation

For complete documentation, see:
- **CLI_USAGE.md** - Detailed usage guide with examples
- **Share-O-Tron server documentation** - For server setup

## 🎯 Need the Server?

This package only installs the CLI client. To set up a Share-O-Tron server:

1. Download the full Share-O-Tron package
2. Or use the one-line server installer:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/user/share-o-tron/main/install.sh | bash
   ```

## 🎉 Get Started

1. Install the CLI tool: `./install-cli.sh`
2. Connect to server: `sot-git setup http://server:3000 password`  
3. Start using Git: `sot-git repos`

**Happy remote Git operations! 🚀**

---

*Share-O-Tron CLI v1.0.0 - Connecting developers to their Git repositories*
