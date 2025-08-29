const jwt = require('jsonwebtoken');
const configManager = require('./config');

class AuthManager {
  constructor() {
    this.folderTokens = new Map(); // Store folder-specific tokens
  }

  generateAdminToken() {
    return jwt.sign(
      { type: 'admin', timestamp: Date.now() },
      configManager.getJwtSecret(),
      { expiresIn: '1h' }
    );
  }

  generateFolderToken(folderPath) {
    const token = jwt.sign(
      { type: 'folder', folderPath, timestamp: Date.now() },
      configManager.getJwtSecret(),
      { expiresIn: '1h' }
    );
    
    // Store token for this folder
    if (!this.folderTokens.has(folderPath)) {
      this.folderTokens.set(folderPath, new Set());
    }
    this.folderTokens.get(folderPath).add(token);
    
    return token;
  }

  verifyAdminToken(token) {
    try {
      const decoded = jwt.verify(token, configManager.getJwtSecret());
      return decoded.type === 'admin';
    } catch (error) {
      return false;
    }
  }

  verifyFolderToken(token, folderPath) {
    try {
      const decoded = jwt.verify(token, configManager.getJwtSecret());
      
      // Check if token is for the specific folder or if it's an admin token
      if (decoded.type === 'admin') return true;
      if (decoded.type === 'folder' && decoded.folderPath === folderPath) return true;
      
      // Check if path starts with authenticated folder path (for subfolders)
      if (decoded.type === 'folder' && folderPath.startsWith(decoded.folderPath)) return true;
      
      return false;
    } catch (error) {
      return false;
    }
  }

  // Middleware for admin routes
  requireAdmin(req, res, next) {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token || !this.verifyAdminToken(token)) {
      return res.status(401).json({ error: 'Admin authentication required' });
    }
    
    next();
  }

  // Middleware for folder access
  async requireFolderAuth(req, res, next) {
    const folderPath = req.query.path || req.body.path || req.body.oldPath || req.body.itemPath;
    if (!folderPath) return next();

    const folders = configManager.getFolders();
    const folder = folders.find(f => folderPath.startsWith(f.path));
    
    if (!folder || !folder.requireAuth) {
      return next();
    }

    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (token && this.verifyFolderToken(token, folder.path)) {
      return next();
    }

    // Check if password is provided in the request
    const password = req.headers['x-folder-password'];
    if (password) {
      const isValid = await configManager.verifyFolderPassword(folder.path, password);
      if (isValid) {
        // Generate and return a token for subsequent requests
        const newToken = this.generateFolderToken(folder.path);
        res.setHeader('X-Auth-Token', newToken);
        return next();
      }
    }

    return res.status(401).json({ 
      error: 'Folder authentication required',
      folderPath: folder.path,
      requireAuth: true 
    });
  }
}

module.exports = new AuthManager();