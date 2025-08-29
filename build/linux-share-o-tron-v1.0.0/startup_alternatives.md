# Share-O-Tron Startup Configuration

## Option 1: Systemd Service (Recommended for Linux)
```bash
# Install as systemd service
sudo ./install_service.sh

# Manage the service
sudo systemctl start share-o-tron    # Start
sudo systemctl stop share-o-tron     # Stop
sudo systemctl restart share-o-tron  # Restart
sudo systemctl status share-o-tron   # Check status
sudo systemctl enable share-o-tron   # Enable auto-start
sudo systemctl disable share-o-tron  # Disable auto-start
```

## Option 2: Crontab (User-level)
```bash
# Edit your crontab
crontab -e

# Add this line to start at boot
@reboot cd /home/default/Desktop/share-o-tron && ./start_server.sh
```

## Option 3: PM2 Process Manager (Node.js apps)
```bash
# Install PM2 globally
npm install -g pm2

# Start Share-O-Tron with PM2
pm2 start server.js --name share-o-tron

# Save PM2 process list
pm2 save

# Setup PM2 to start on boot
pm2 startup
# Follow the instructions printed by the command
```

## Option 4: Docker Container
```dockerfile
# Create a Dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3000
CMD ["node", "server.js"]
```

```bash
# Build and run
docker build -t share-o-tron .
docker run -d --restart=always -p 3000:3000 --name share-o-tron share-o-tron
```

## Option 5: Desktop Autostart (GUI Systems)

### For GNOME/Ubuntu:
Create file: `~/.config/autostart/share-o-tron.desktop`
```ini
[Desktop Entry]
Type=Application
Name=Share-O-Tron
Exec=/home/default/Desktop/share-o-tron/start_server.sh
Hidden=false
NoDisplay=false
X-GNOME-Autostart-enabled=true
```

### For macOS:
Create plist file: `~/Library/LaunchAgents/com.shareotron.plist`
```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.shareotron</string>
    <key>ProgramArguments</key>
    <array>
        <string>/usr/local/bin/node</string>
        <string>/Users/username/share-o-tron/server.js</string>
    </array>
    <key>WorkingDirectory</key>
    <string>/Users/username/share-o-tron</string>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <true/>
</dict>
</plist>
```

Then load it:
```bash
launchctl load ~/Library/LaunchAgents/com.shareotron.plist
```

### For Windows:
Use Task Scheduler or create a batch file in the Startup folder:
```batch
@echo off
cd /d "C:\path\to\share-o-tron"
node server.js
```

## Option 6: Supervisor (Alternative to systemd)
```ini
# /etc/supervisor/conf.d/share-o-tron.conf
[program:share-o-tron]
command=/usr/bin/node /home/default/Desktop/share-o-tron/server.js
directory=/home/default/Desktop/share-o-tron
user=default
autostart=true
autorestart=true
stderr_logfile=/var/log/share-o-tron.err.log
stdout_logfile=/var/log/share-o-tron.out.log
```

```bash
# Reload and start
sudo supervisorctl reread
sudo supervisorctl update
sudo supervisorctl start share-o-tron
```