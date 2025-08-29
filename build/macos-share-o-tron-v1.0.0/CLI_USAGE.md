# Share-O-Tron CLI Bridge

A powerful command-line interface that allows you to perform Git operations on remote Share-O-Tron repositories from any bash/zsh terminal.

## 🚀 Installation

### Automatic Installation
```bash
# From the Share-O-Tron directory
./install-cli.sh
```

### Manual Installation
```bash
# Copy the CLI tool to your PATH
sudo cp sot-git /usr/local/bin/
# Or for user installation
cp sot-git ~/.local/bin/
chmod +x ~/.local/bin/sot-git
```

## 🔧 Setup

### Initial Configuration
```bash
# Setup connection to your Share-O-Tron server
sot-git setup http://your-server-ip:3000 your_admin_password

# Example
sot-git setup http://192.168.1.100:3000 mypassword
```

### Verify Setup
```bash
# Check configuration
sot-git config

# List available repositories
sot-git repos
```

## 📚 Usage Guide

### Repository Management

#### List Repositories
```bash
sot-git repos
```

#### Repository Status
```bash
sot-git status my-repo
```

### Git Operations

#### Basic Git Commands
```bash
# Execute any git command
sot-git git my-repo "status"
sot-git git my-repo "log --oneline -5"
sot-git git my-repo "diff"

# Quick operations
sot-git status my-repo
sot-git pull my-repo
sot-git push my-repo
sot-git log my-repo 10
```

#### Working with Branches
```bash
# List branches
sot-git branch my-repo list

# Create new branch
sot-git branch my-repo create new-feature

# Switch branch
sot-git branch my-repo switch main

# Or use direct git commands
sot-git git my-repo "checkout -b feature-branch"
sot-git git my-repo "merge feature-branch"
```

#### Commit Operations
```bash
# Stage and commit files
sot-git git my-repo "add ."
sot-git git my-repo "commit -m 'Update from CLI'"

# Push to remote
sot-git push my-repo

# Or combine operations
sot-git git my-repo "add . && git commit -m 'Quick update' && git push"
```

### File Operations

#### Browse Files
```bash
# List files in repository
sot-git ls my-repo

# View file content
sot-git cat my-repo README.md

# Show specific directory
sot-git git my-repo "ls-files src/"
```

### Advanced Git Operations

#### Stashing
```bash
sot-git git my-repo "stash push -m 'Work in progress'"
sot-git git my-repo "stash pop"
sot-git git my-repo "stash list"
```

#### Rebase and Reset
```bash
sot-git git my-repo "rebase -i HEAD~3"
sot-git git my-repo "reset --hard HEAD~1"
sot-git git my-repo "cherry-pick abc123"
```

#### Remote Management
```bash
sot-git git my-repo "remote -v"
sot-git git my-repo "remote add upstream https://github.com/original/repo.git"
sot-git git my-repo "fetch upstream"
```

## 🔐 Authentication

### Server Authentication
The CLI uses admin credentials to authenticate with the Share-O-Tron server:
- Username: `cli` (fixed)
- Password: Your admin password from Share-O-Tron

### Git Repository Authentication
For private repositories, you can use:

#### HTTPS with Personal Access Token
```bash
# GitHub example
sot-git git my-repo "remote set-url origin https://username:token@github.com/user/repo.git"
sot-git push my-repo
```

#### SSH Keys
Ensure your SSH keys are set up on the Share-O-Tron server:
```bash
# Copy your SSH key to the server
ssh-copy-id user@shareotron-server

# Then use SSH URLs
sot-git git my-repo "remote set-url origin git@github.com:user/repo.git"
```

## 📋 Command Reference

### Setup Commands
- `sot-git setup <server_url> <admin_password>` - Configure CLI connection
- `sot-git config` - Show current configuration
- `sot-git repos` - List available repositories

### Git Commands
- `sot-git git <repo> <command>` - Execute any git command
- `sot-git status <repo>` - Show repository status
- `sot-git pull <repo>` - Pull from remote
- `sot-git push <repo> [branch]` - Push to remote
- `sot-git log <repo> [count]` - Show commit history
- `sot-git branch <repo> [action] [name]` - Branch operations

### File Commands
- `sot-git ls <repo> [path]` - List files
- `sot-git cat <repo> <file>` - Show file content

### Utility Commands
- `sot-git help` - Show help
- `sot-git version` - Show version

## 🚀 Advanced Workflows

### Continuous Integration
```bash
#!/bin/bash
# ci-deploy.sh

REPO="my-website"
SERVER="http://192.168.1.100:3000"

# Pull latest changes
sot-git pull $REPO

# Run tests (on remote server)
sot-git git $REPO "npm test"

# Deploy if tests pass
if [ $? -eq 0 ]; then
    sot-git git $REPO "npm run deploy"
    echo "✅ Deployment successful"
else
    echo "❌ Tests failed, deployment aborted"
fi
```

### Multi-Repository Management
```bash
#!/bin/bash
# sync-all-repos.sh

# Get list of all repositories
repos=$(sot-git repos | grep -E "^\s\s" | awk '{print $1}')

for repo in $repos; do
    echo "🔄 Syncing $repo..."
    sot-git pull $repo
    sot-git status $repo
    echo "✅ $repo synced"
done
```

### Development Workflow
```bash
# Start feature development
sot-git git my-project "checkout -b feature/new-api"
sot-git git my-project "push -u origin feature/new-api"

# Work on feature...
# (make changes through Share-O-Tron web interface or other means)

# Commit and push
sot-git git my-project "add ."
sot-git git my-project "commit -m 'Implement new API endpoint'"
sot-git push my-project

# Merge back to main
sot-git git my-project "checkout main"
sot-git git my-project "merge feature/new-api"
sot-git push my-project main
```

## 🐛 Troubleshooting

### Common Issues

#### "Not configured" Error
```bash
# Solution: Run setup command
sot-git setup http://your-server:3000 your_password
```

#### "Repository not found" Error
```bash
# Check available repositories
sot-git repos

# Ensure repository name matches exactly
```

#### "Authentication failed" Error
```bash
# Verify admin password
sot-git setup http://your-server:3000 correct_password

# Check server is running
curl http://your-server:3000/api/admin/check
```

#### "Python3 required" Warning
```bash
# Install Python 3
sudo apt-get install python3  # Ubuntu/Debian
brew install python3          # macOS
```

### Configuration Location
- Linux/macOS: `~/.shareotron/config`
- Contains server URL and authentication token

### Logs and Debugging
```bash
# Enable verbose curl output (modify sot-git script)
# Add -v flag to curl commands for debugging

# Check server logs
tail -f /path/to/shareotron/share-o-tron.log
```

## 🌟 Examples

### Daily Developer Workflow
```bash
# Morning sync
sot-git repos
sot-git pull frontend
sot-git pull backend
sot-git status frontend

# Work on feature
sot-git git frontend "checkout -b feature/user-dashboard"

# End of day commit
sot-git git frontend "add src/components/Dashboard.js"
sot-git git frontend "commit -m 'Add user dashboard component'"
sot-git push frontend

# Code review preparation
sot-git git frontend "push origin feature/user-dashboard"
```

### Release Management
```bash
# Prepare release
sot-git git my-app "checkout main"
sot-git git my-app "pull origin main"
sot-git git my-app "tag v1.2.0"
sot-git git my-app "push origin v1.2.0"

# Deploy
sot-git git my-app "checkout production"
sot-git git my-app "merge main"
sot-git push my-app production
```

This CLI bridge transforms Share-O-Tron into a powerful remote Git server that you can interact with from any terminal! 🎉