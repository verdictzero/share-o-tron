const fs = require('fs').promises;
const path = require('path');
const bcrypt = require('bcryptjs');

const CONFIG_FILE = path.join(__dirname, 'config.json');

const defaultConfig = {
  adminPassword: null,
  folders: [
    { 
      name: 'Desktop', 
      path: '/home/default/Share-O-Tron',
      password: null,
      requireAuth: false
    }
  ],
  jwtSecret: require('crypto').randomBytes(32).toString('hex'),
  sessionTimeout: 3600000 // 1 hour in milliseconds
};

class ConfigManager {
  constructor() {
    this.config = null;
  }

  async load() {
    try {
      const data = await fs.readFile(CONFIG_FILE, 'utf8');
      this.config = JSON.parse(data);
    } catch (error) {
      this.config = { ...defaultConfig };
      await this.save();
    }
    return this.config;
  }

  async save() {
    await fs.writeFile(CONFIG_FILE, JSON.stringify(this.config, null, 2));
  }

  async setAdminPassword(password) {
    const hashedPassword = await bcrypt.hash(password, 10);
    this.config.adminPassword = hashedPassword;
    await this.save();
  }

  async verifyAdminPassword(password) {
    if (!this.config.adminPassword) return false;
    return await bcrypt.compare(password, this.config.adminPassword);
  }

  async setFolderPassword(folderPath, password) {
    const folder = this.config.folders.find(f => f.path === folderPath);
    if (folder) {
      if (password) {
        folder.password = await bcrypt.hash(password, 10);
        folder.requireAuth = true;
      } else {
        folder.password = null;
        folder.requireAuth = false;
      }
      await this.save();
    }
  }

  async verifyFolderPassword(folderPath, password) {
    const folder = this.config.folders.find(f => f.path === folderPath);
    if (!folder || !folder.requireAuth || !folder.password) return true;
    return await bcrypt.compare(password, folder.password);
  }

  addFolder(name, folderPath) {
    this.config.folders.push({
      name,
      path: folderPath,
      password: null,
      requireAuth: false
    });
    return this.save();
  }

  removeFolder(folderPath) {
    this.config.folders = this.config.folders.filter(f => f.path !== folderPath);
    return this.save();
  }

  getFolders() {
    return this.config.folders.map(f => ({
      name: f.name,
      path: f.path,
      requireAuth: f.requireAuth
    }));
  }

  getJwtSecret() {
    return this.config.jwtSecret;
  }

  getSessionTimeout() {
    return this.config.sessionTimeout;
  }

  isAdminConfigured() {
    return !!this.config.adminPassword;
  }
}

module.exports = new ConfigManager();