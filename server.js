const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const multer = require('multer');
const cors = require('cors');
const { exec } = require('child_process');
const { promisify } = require('util');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const chokidar = require('chokidar');
const execAsync = promisify(exec);
const configManager = require('./config');
const authManager = require('./auth');
const gitManager = require('./git-manager');

const app = express();
const PORT = 3000;

// Initialize config on startup
let SHARED_FOLDERS = [];
let watchFolders = new Map(); // Map of username -> { watchPath, targetFolder, watcher }

(async () => {
  await configManager.load();
  SHARED_FOLDERS = configManager.getFolders();
  await initializeUserPaths();
})();

// Initialize user paths and auto-sync folders
async function initializeUserPaths() {
  try {
    for (const folder of SHARED_FOLDERS) {
      const basePath = folder.path;
      
      // Check if base shared folder exists
      try {
        await fs.access(basePath);
      } catch (error) {
        console.log(`Creating shared folder: ${basePath}`);
        await fs.mkdir(basePath, { recursive: true });
      }
      
      // Scan for existing users and create __auto-sync folders if needed
      try {
        const entries = await fs.readdir(basePath, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isDirectory() && !entry.name.startsWith('.')) {
            const userPath = path.join(basePath, entry.name);
            const autoSyncPath = path.join(userPath, '__auto-sync');
            
            // Create __auto-sync folder if it doesn't exist
            try {
              await fs.access(autoSyncPath);
            } catch (error) {
              console.log(`Creating auto-sync folder for user: ${entry.name}`);
              await fs.mkdir(autoSyncPath, { recursive: true });
            }
          }
        }
      } catch (error) {
        console.log(`No existing users found in ${basePath}`);
      }
    }
  } catch (error) {
    console.error('Error initializing user paths:', error);
  }
}

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadPath = req.body.path || SHARED_FOLDERS[0].path;
    const username = req.body.username;
    const relativePath = req.body.relativePath;
    const isAutoSync = req.body.autoSync === 'true';
    const localFolderName = req.body.localFolderName;
    
    console.log(`📤 Upload request - User: ${username}, AutoSync: ${isAutoSync}, Folder: ${localFolderName}, Path: ${relativePath}`);
    
    // Create user subfolder if username provided
    if (username) {
      let userPath = path.join(uploadPath, username);
      
      // Ensure user folder exists with safety checks
      if (username.match(/^[a-zA-Z0-9_-]+$/) && username.length >= 2) {
        try {
          await fs.mkdir(userPath, { recursive: true });
        } catch (error) {
          console.error(`Error creating user folder ${userPath}:`, error);
        }
      }
      
      // For auto-sync, create special folder structure: [username]/__auto-sync/[local-folder-name]
      if (isAutoSync && localFolderName) {
        // First ensure user folder exists
        const baseUserPath = path.join(uploadPath, username);
        await fs.mkdir(baseUserPath, { recursive: true });
        
        // Then ensure __auto-sync folder exists
        const autoSyncBasePath = path.join(baseUserPath, '__auto-sync');
        await fs.mkdir(autoSyncBasePath, { recursive: true });
        
        // Finally create the local folder name directory
        userPath = path.join(autoSyncBasePath, localFolderName);
        await fs.mkdir(userPath, { recursive: true });
        
        // If relativePath is provided, maintain folder structure within auto-sync folder
        if (relativePath) {
          const relativeDir = path.dirname(relativePath);
          if (relativeDir && relativeDir !== '.') {
            userPath = path.join(userPath, relativeDir);
          }
        }
        
        console.log(`📁 Auto-sync folder structure: ${userPath}`);
      } else if (relativePath) {
        // Regular upload with folder structure
        const relativeDir = path.dirname(relativePath);
        if (relativeDir && relativeDir !== '.') {
          userPath = path.join(userPath, relativeDir);
        }
      }
      
      try {
        await fs.mkdir(userPath, { recursive: true });
        console.log(`📁 Upload destination: ${userPath}`);
        cb(null, userPath);
      } catch (error) {
        console.error('Error creating user folder:', error);
        cb(null, uploadPath);
      }
    } else {
      cb(null, uploadPath);
    }
  },
  filename: async (req, file, cb) => {
    const uploadPath = req.body.path || SHARED_FOLDERS[0].path;
    const username = req.body.username;
    const isAutoSync = req.body.autoSync === 'true';
    const localFolderName = req.body.localFolderName;
    const relativePath = req.body.relativePath;
    
    // Build the full target path based on whether it's auto-sync
    let targetPath = uploadPath;
    if (username) {
      targetPath = path.join(uploadPath, username);
      
      if (isAutoSync && localFolderName) {
        targetPath = path.join(uploadPath, username, '__auto-sync', localFolderName);
        
        if (relativePath) {
          const relativeDir = path.dirname(relativePath);
          if (relativeDir && relativeDir !== '.') {
            targetPath = path.join(targetPath, relativeDir);
          }
        }
      } else if (relativePath) {
        const relativeDir = path.dirname(relativePath);
        if (relativeDir && relativeDir !== '.') {
          targetPath = path.join(targetPath, relativeDir);
        }
      }
    }
    
    const originalName = file.originalname;
    
    try {
      // Check if file exists and generate unique name if needed
      const fullPath = path.join(targetPath, originalName);
      const exists = await fs.access(fullPath).then(() => true).catch(() => false);
      
      if (exists) {
        // Generate 8-character GUID
        const guid = crypto.randomBytes(4).toString('hex');
        const ext = path.extname(originalName);
        const nameWithoutExt = path.basename(originalName, ext);
        const uniqueName = `${nameWithoutExt}_${guid}${ext}`;
        cb(null, uniqueName);
      } else {
        cb(null, originalName);
      }
    } catch (error) {
      cb(null, originalName);
    }
  }
});

const upload = multer({ storage });

app.get('/api/folders', (req, res) => {
  SHARED_FOLDERS = configManager.getFolders();
  res.json(SHARED_FOLDERS);
});

app.get('/api/browse', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const requestPath = req.query.path || SHARED_FOLDERS[0].path;
    
    const isAllowed = SHARED_FOLDERS.some(folder => 
      requestPath.startsWith(folder.path)
    );
    
    if (!isAllowed) {
      return res.status(403).json({ error: 'Access denied to this path' });
    }

    const files = await fs.readdir(requestPath);
    const items = [];

    for (const file of files) {
      const filePath = path.join(requestPath, file);
      try {
        const stats = await fs.stat(filePath);
        
        // Skip metadata files from display
        if (file === '.share-o-tron-metadata.json') {
          continue;
        }
        
        // Get file metadata if it exists
        const metadata = await getFileMetadata(filePath);
        
        items.push({
          name: file,
          path: filePath,
          isDirectory: stats.isDirectory(),
          size: stats.size,
          modified: stats.mtime,
          uploadedBy: metadata?.uploadedBy || null,
          uploadDate: metadata?.uploadDate || null
        });
      } catch (err) {
        console.error(`Error accessing ${filePath}:`, err);
      }
    }

    items.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) {
        return a.isDirectory ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });

    res.json({
      currentPath: requestPath,
      items,
      canGoUp: SHARED_FOLDERS.some(folder => 
        requestPath !== folder.path && requestPath.startsWith(folder.path)
      )
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/download', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const filePath = req.query.path;
    
    const isAllowed = SHARED_FOLDERS.some(folder => 
      filePath.startsWith(folder.path)
    );
    
    if (!isAllowed) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const stats = await fs.stat(filePath);
    if (stats.isDirectory()) {
      return res.status(400).json({ error: 'Cannot download directories' });
    }

    // Calculate checksum for download verification
    const fileBuffer = await fs.readFile(filePath);
    const checksum = crypto.createHash('sha256').update(fileBuffer).digest('hex');
    
    // Set checksum header
    res.setHeader('X-File-Checksum', checksum);
    res.setHeader('Content-Length', stats.size);
    
    res.download(filePath);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/upload', authManager.requireFolderAuth.bind(authManager), upload.array('files'), async (req, res) => {
  try {
    const uploadedFiles = [];
    const clientChecksum = req.body.checksum;
    const username = req.body.username;
    
    for (const file of req.files) {
      // Calculate server-side checksum
      const fileBuffer = await fs.readFile(file.path);
      const serverChecksum = crypto.createHash('sha256').update(fileBuffer).digest('hex');
      
      // Store file metadata
      const fileMetadata = {
        filename: file.filename,
        originalname: file.originalname,
        size: file.size,
        checksum: serverChecksum,
        uploadedBy: username,
        uploadDate: new Date().toISOString(),
        path: file.path
      };
      
      // Save metadata to .metadata file in the same directory
      await saveFileMetadata(file.path, fileMetadata);
      
      uploadedFiles.push({
        filename: file.filename,
        size: file.size,
        checksum: serverChecksum,
        uploadedBy: username
      });
    }
    
    res.json({ 
      message: 'Files uploaded successfully',
      files: uploadedFiles,
      checksum: uploadedFiles.length === 1 ? uploadedFiles[0].checksum : null
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/create-folder', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: folderPath, name } = req.body;
    
    const isAllowed = SHARED_FOLDERS.some(folder => 
      folderPath.startsWith(folder.path)
    );
    
    if (!isAllowed) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const newFolderPath = path.join(folderPath, name);
    await fs.mkdir(newFolderPath, { recursive: true });
    
    res.json({ message: 'Folder created successfully', path: newFolderPath });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/delete', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: itemPath } = req.body;
    
    const isAllowed = SHARED_FOLDERS.some(folder => 
      itemPath.startsWith(folder.path) && itemPath !== folder.path
    );
    
    if (!isAllowed) {
      return res.status(403).json({ error: 'Access denied or cannot delete root folder' });
    }

    const stats = await fs.stat(itemPath);
    
    if (stats.isDirectory()) {
      await fs.rmdir(itemPath, { recursive: true });
    } else {
      await fs.unlink(itemPath);
    }
    
    res.json({ message: 'Item deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/rename', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { oldPath, newName } = req.body;
    
    const isAllowed = SHARED_FOLDERS.some(folder => 
      oldPath.startsWith(folder.path) && oldPath !== folder.path
    );
    
    if (!isAllowed) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const dir = path.dirname(oldPath);
    const newPath = path.join(dir, newName);
    
    await fs.rename(oldPath, newPath);
    
    res.json({ message: 'Renamed successfully', newPath });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Admin API endpoints
app.post('/api/admin/login', async (req, res) => {
  try {
    const { password } = req.body;
    
    if (!configManager.isAdminConfigured()) {
      // First time setup - set the admin password
      await configManager.setAdminPassword(password);
      const token = authManager.generateAdminToken();
      return res.json({ token, firstTimeSetup: true });
    }
    
    const isValid = await configManager.verifyAdminPassword(password);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid password' });
    }
    
    const token = authManager.generateAdminToken();
    res.json({ token });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/admin/config', authManager.requireAdmin.bind(authManager), (req, res) => {
  const folders = configManager.getFolders();
  res.json({ folders });
});

app.post('/api/admin/folder', authManager.requireAdmin.bind(authManager), async (req, res) => {
  try {
    const { name, path: folderPath } = req.body;
    await configManager.addFolder(name, folderPath);
    SHARED_FOLDERS = configManager.getFolders();
    res.json({ message: 'Folder added successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/admin/folder', authManager.requireAdmin.bind(authManager), async (req, res) => {
  try {
    const { path: folderPath } = req.body;
    await configManager.removeFolder(folderPath);
    SHARED_FOLDERS = configManager.getFolders();
    res.json({ message: 'Folder removed successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/admin/folder-password', authManager.requireAdmin.bind(authManager), async (req, res) => {
  try {
    const { path: folderPath, password } = req.body;
    await configManager.setFolderPassword(folderPath, password);
    SHARED_FOLDERS = configManager.getFolders();
    res.json({ message: 'Folder password updated' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/admin/change-password', authManager.requireAdmin.bind(authManager), async (req, res) => {
  try {
    const { newPassword } = req.body;
    await configManager.setAdminPassword(newPassword);
    res.json({ message: 'Admin password changed successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/admin/check', (req, res) => {
  res.json({ configured: configManager.isAdminConfigured() });
});

// Maintenance endpoints
app.post('/api/admin/maintenance', authManager.requireAdmin.bind(authManager), async (req, res) => {
  try {
    const { operation } = req.body;
    const maintenanceScript = path.join(__dirname, 'maintenance.sh');
    
    // Set content type for streaming
    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('Transfer-Encoding', 'chunked');
    
    // Stream the output as it happens
    const { spawn } = require('child_process');
    const process = spawn(maintenanceScript, [operation], {
      cwd: __dirname,
      env: { ...process.env }
    });
    
    process.stdout.on('data', (data) => {
      res.write(data.toString());
    });
    
    process.stderr.on('data', (data) => {
      res.write(`ERROR: ${data.toString()}`);
    });
    
    process.on('close', (code) => {
      res.write(`\nMaintenance operation completed with exit code: ${code}\n`);
      res.end();
    });
    
    process.on('error', (error) => {
      res.write(`\nProcess error: ${error.message}\n`);
      res.end();
    });
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/admin/maintenance-logs', authManager.requireAdmin.bind(authManager), async (req, res) => {
  try {
    const logFile = path.join(__dirname, 'maintenance.log');
    
    try {
      const logs = await fs.readFile(logFile, 'utf8');
      res.setHeader('Content-Type', 'text/plain');
      res.send(logs);
    } catch (error) {
      if (error.code === 'ENOENT') {
        res.setHeader('Content-Type', 'text/plain');
        res.send('No maintenance logs found.\n');
      } else {
        throw error;
      }
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Folder authentication endpoint
app.post('/api/folder-auth', async (req, res) => {
  try {
    const { folderPath, password } = req.body;
    const isValid = await configManager.verifyFolderPassword(folderPath, password);
    
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid password' });
    }
    
    const token = authManager.generateFolderToken(folderPath);
    res.json({ token });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Enhanced Git operations endpoints
app.get('/api/git/status', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath } = req.query;
    const result = await gitManager.status(repoPath);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/git/pull', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath, username, password, sshKey } = req.body;
    const result = await gitManager.pull(repoPath, { username, password, sshKey });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message, details: error.stderr });
  }
});

app.post('/api/git/push', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath, branch, remote, username, password, sshKey } = req.body;
    const result = await gitManager.push(repoPath, { branch, remote, username, password, sshKey });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message, details: error.stderr });
  }
});

app.post('/api/git/commit', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath, message, files } = req.body;
    const result = await gitManager.commit(repoPath, message, files || ['.']);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message, details: error.stderr });
  }
});

app.get('/api/git/log', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath, count } = req.query;
    const result = await gitManager.log(repoPath, parseInt(count) || 10);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/git/check', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath } = req.query;
    const isGitRepo = await gitManager.isGitRepo(repoPath);
    res.json({ isGitRepo });
  } catch (error) {
    res.json({ isGitRepo: false });
  }
});

// New enhanced Git endpoints
app.post('/api/git/clone', authManager.requireAdmin.bind(authManager), async (req, res) => {
  try {
    const { url, targetPath, username, password, sshKey } = req.body;
    const result = await gitManager.clone(url, targetPath, { username, password, sshKey });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message, details: error.stderr });
  }
});

app.post('/api/git/init', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath, bare } = req.body;
    const result = await gitManager.init(repoPath, bare);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/git/branches', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath, includeRemote } = req.query;
    const result = await gitManager.branches(repoPath, includeRemote === 'true');
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/git/branch', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath, action, branchName, fromBranch } = req.body;
    let result;
    
    switch (action) {
      case 'create':
        result = await gitManager.createBranch(repoPath, branchName, fromBranch);
        break;
      case 'switch':
        result = await gitManager.switchBranch(repoPath, branchName);
        break;
      default:
        throw new Error('Invalid branch action');
    }
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message, details: error.stderr });
  }
});

app.post('/api/git/merge', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath, branchName, noFastForward } = req.body;
    const result = await gitManager.merge(repoPath, branchName, { noFastForward });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message, details: error.stderr });
  }
});

app.post('/api/git/fetch', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath, remote, username, password, sshKey } = req.body;
    const result = await gitManager.fetch(repoPath, remote, { username, password, sshKey });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message, details: error.stderr });
  }
});

app.post('/api/git/remote', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath, action, name, url } = req.body;
    let result;
    
    switch (action) {
      case 'add':
        result = await gitManager.addRemote(repoPath, name, url);
        break;
      case 'remove':
        result = await gitManager.removeRemote(repoPath, name);
        break;
      default:
        throw new Error('Invalid remote action');
    }
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/git/diff', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath, file, staged } = req.query;
    const result = await gitManager.diff(repoPath, file, staged === 'true');
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/git/stash', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath, action, message } = req.body;
    const result = await gitManager.stash(repoPath, message, action);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/git/reset', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath, target, hard } = req.body;
    const result = await gitManager.reset(repoPath, target, hard);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Git command terminal - execute any git command
app.post('/api/git/command', authManager.requireFolderAuth.bind(authManager), async (req, res) => {
  try {
    const { path: repoPath, command, username, password, sshKey } = req.body;
    const result = await gitManager.executeRawCommand(repoPath, command, { username, password, sshKey });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message, details: error.stderr });
  }
});

// Helper function to calculate file checksum
async function calculateFileChecksum(filePath) {
  const fileBuffer = await fs.readFile(filePath);
  return crypto.createHash('sha256').update(fileBuffer).digest('hex');
}

// File metadata management
async function saveFileMetadata(filePath, metadata) {
  try {
    const dir = path.dirname(filePath);
    const metadataFile = path.join(dir, '.share-o-tron-metadata.json');
    
    let allMetadata = {};
    try {
      const existing = await fs.readFile(metadataFile, 'utf8');
      allMetadata = JSON.parse(existing);
    } catch (error) {
      // File doesn't exist yet, start fresh
    }
    
    allMetadata[path.basename(filePath)] = metadata;
    await fs.writeFile(metadataFile, JSON.stringify(allMetadata, null, 2));
  } catch (error) {
    console.error('Error saving file metadata:', error);
  }
}

async function getFileMetadata(filePath) {
  try {
    const dir = path.dirname(filePath);
    const metadataFile = path.join(dir, '.share-o-tron-metadata.json');
    const filename = path.basename(filePath);
    
    const data = await fs.readFile(metadataFile, 'utf8');
    const allMetadata = JSON.parse(data);
    return allMetadata[filename] || null;
  } catch (error) {
    return null;
  }
}

// CLI Bridge API - For external command line tools
app.post('/api/cli/auth', async (req, res) => {
  try {
    const { username, password } = req.body;
    
    // For CLI access, we'll use a special CLI token
    if (username === 'cli' && await configManager.verifyAdminPassword(password)) {
      const token = jwt.sign(
        { type: 'cli', timestamp: Date.now() },
        configManager.getJwtSecret(),
        { expiresIn: '24h' } // Longer expiry for CLI usage
      );
      res.json({ token, message: 'CLI authentication successful' });
    } else {
      res.status(401).json({ error: 'Invalid CLI credentials' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// CLI Git Bridge - Execute git commands remotely
app.post('/api/cli/git', async (req, res) => {
  try {
    // Verify CLI token
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ error: 'CLI token required' });
    }
    
    const decoded = jwt.verify(token, configManager.getJwtSecret());
    if (decoded.type !== 'cli') {
      return res.status(401).json({ error: 'Invalid CLI token' });
    }
    
    const { repoPath, command, gitAuth, workingDir } = req.body;
    
    // Validate repository path is within allowed folders
    const folders = configManager.getFolders();
    const isAllowed = folders.some(folder => repoPath.startsWith(folder.path));
    if (!isAllowed) {
      return res.status(403).json({ error: 'Repository path not allowed' });
    }
    
    // Execute git command
    const result = await gitManager.executeRawCommand(repoPath, command, gitAuth || {});
    
    res.json({
      success: true,
      stdout: result.stdout,
      stderr: result.stderr,
      repoPath,
      command
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
      details: error.stderr || error.stdout
    });
  }
});

// CLI Repository Management
app.get('/api/cli/repos', async (req, res) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    const decoded = jwt.verify(token, configManager.getJwtSecret());
    if (decoded.type !== 'cli') {
      return res.status(401).json({ error: 'Invalid CLI token' });
    }
    
    const folders = configManager.getFolders();
    const repos = [];
    
    for (const folder of folders) {
      try {
        const items = await fs.readdir(folder.path);
        for (const item of items) {
          const itemPath = path.join(folder.path, item);
          const stats = await fs.stat(itemPath);
          if (stats.isDirectory()) {
            const isGitRepo = await gitManager.isGitRepo(itemPath);
            if (isGitRepo) {
              repos.push({
                name: item,
                path: itemPath,
                folder: folder.name
              });
            }
          }
        }
      } catch (error) {
        // Folder might not exist or no access
      }
    }
    
    res.json({ repos });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// CLI File Operations
app.post('/api/cli/files', async (req, res) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    const decoded = jwt.verify(token, configManager.getJwtSecret());
    if (decoded.type !== 'cli') {
      return res.status(401).json({ error: 'Invalid CLI token' });
    }
    
    const { action, repoPath, files } = req.body;
    
    // Validate repository path
    const folders = configManager.getFolders();
    const isAllowed = folders.some(folder => repoPath.startsWith(folder.path));
    if (!isAllowed) {
      return res.status(403).json({ error: 'Repository path not allowed' });
    }
    
    switch (action) {
      case 'list':
        const items = await fs.readdir(repoPath);
        const fileList = [];
        for (const item of items) {
          const itemPath = path.join(repoPath, item);
          const stats = await fs.stat(itemPath);
          fileList.push({
            name: item,
            path: itemPath,
            isDirectory: stats.isDirectory(),
            size: stats.size,
            modified: stats.mtime
          });
        }
        res.json({ files: fileList });
        break;
        
      case 'read':
        const filePath = path.join(repoPath, files[0]);
        const content = await fs.readFile(filePath, 'utf8');
        res.json({ content, file: files[0] });
        break;
        
      case 'write':
        const writeFilePath = path.join(repoPath, files[0]);
        await fs.writeFile(writeFilePath, req.body.content, 'utf8');
        res.json({ success: true, message: `File ${files[0]} written` });
        break;
        
      default:
        res.status(400).json({ error: 'Invalid file action' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Checksum sync endpoint for rsync-style comparison
app.post('/api/checksync', async (req, res) => {
  try {
    const { username, relativePath, checksum, localFolderName } = req.body;
    
    if (!username || !relativePath || !checksum) {
      return res.status(400).json({ error: 'Missing required parameters' });
    }
    
    // Construct the full path to check - use auto-sync structure if localFolderName provided
    let fullPath;
    if (localFolderName) {
      // Auto-sync structure: [shared-folder]/[username]/__auto-sync/[local-folder-name]/[relative-path]
      const autoSyncPath = path.join(SHARED_FOLDERS[0].path, username, '__auto-sync', localFolderName);
      fullPath = path.join(autoSyncPath, relativePath);
    } else {
      // Regular user folder structure
      const userFolder = path.join(SHARED_FOLDERS[0].path, username);
      fullPath = path.join(userFolder, relativePath);
    }
    
    // Check if file exists
    const exists = await fs.access(fullPath).then(() => true).catch(() => false);
    
    if (!exists) {
      return res.json({ needsSync: true, reason: 'file_not_found' });
    }
    
    // Calculate server file checksum
    const serverChecksum = await calculateFileChecksum(fullPath);
    
    if (serverChecksum !== checksum) {
      return res.json({ needsSync: true, reason: 'checksum_mismatch' });
    }
    
    // File is in sync
    res.json({ needsSync: false });
    
  } catch (error) {
    console.error('Checksync error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Auto-sync functionality (keeping for backward compatibility but simplified)
async function setupAutoSync(username, watchPath, targetFolder) {
  try {
    // Stop existing watcher if any
    if (watchFolders.has(username)) {
      const existing = watchFolders.get(username);
      existing.watcher.close();
    }
    
    // Create target user folder
    const userTargetPath = path.join(targetFolder, username);
    await fs.mkdir(userTargetPath, { recursive: true });
    
    // Setup file watcher
    const watcher = chokidar.watch(watchPath, {
      ignored: /^\./, // ignore dotfiles
      persistent: true,
      ignoreInitial: true
    });
    
    watcher.on('add', async (filePath) => {
      await syncFileToServer(filePath, userTargetPath, username);
    });
    
    watcher.on('error', error => {
      console.error(`Auto-sync error for ${username}:`, error);
    });
    
    watchFolders.set(username, {
      watchPath,
      targetFolder: userTargetPath,
      watcher
    });
    
    console.log(`Auto-sync enabled for ${username}: ${watchPath} -> ${userTargetPath}`);
    return true;
  } catch (error) {
    console.error('Failed to setup auto-sync:', error);
    return false;
  }
}

async function syncFileToServer(sourceFile, targetDir, username) {
  try {
    const filename = path.basename(sourceFile);
    let targetFile = path.join(targetDir, filename);
    
    // Check if file exists and generate unique name if needed
    const exists = await fs.access(targetFile).then(() => true).catch(() => false);
    if (exists) {
      const guid = crypto.randomBytes(4).toString('hex');
      const ext = path.extname(filename);
      const nameWithoutExt = path.basename(filename, ext);
      const uniqueName = `${nameWithoutExt}_${guid}${ext}`;
      targetFile = path.join(targetDir, uniqueName);
    }
    
    // Copy file
    await fs.copyFile(sourceFile, targetFile);
    
    // Calculate checksum and save metadata
    const fileBuffer = await fs.readFile(targetFile);
    const checksum = crypto.createHash('sha256').update(fileBuffer).digest('hex');
    const stats = await fs.stat(targetFile);
    
    const metadata = {
      filename: path.basename(targetFile),
      originalname: filename,
      size: stats.size,
      checksum,
      uploadedBy: username,
      uploadDate: new Date().toISOString(),
      path: targetFile,
      autoSynced: true
    };
    
    await saveFileMetadata(targetFile, metadata);
    
    console.log(`Auto-synced: ${filename} -> ${path.basename(targetFile)} (${username})`);
  } catch (error) {
    console.error('Auto-sync file error:', error);
  }
}

// Auto-sync API endpoints
app.post('/api/autosync/setup', async (req, res) => {
  try {
    const { username, watchPath, targetFolder } = req.body;
    
    if (!username || !watchPath || !targetFolder) {
      return res.status(400).json({ error: 'Missing required parameters' });
    }
    
    // Validate target folder is in shared folders
    const isAllowed = SHARED_FOLDERS.some(folder => targetFolder.startsWith(folder.path));
    if (!isAllowed) {
      return res.status(403).json({ error: 'Target folder not allowed' });
    }
    
    // Check if watch path exists
    const watchExists = await fs.access(watchPath).then(() => true).catch(() => false);
    if (!watchExists) {
      return res.status(404).json({ error: 'Watch folder does not exist' });
    }
    
    const success = await setupAutoSync(username, watchPath, targetFolder);
    
    if (success) {
      res.json({ message: 'Auto-sync setup successfully', watchPath, targetFolder: path.join(targetFolder, username) });
    } else {
      res.status(500).json({ error: 'Failed to setup auto-sync' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/autosync/stop', async (req, res) => {
  try {
    const { username } = req.body;
    
    if (watchFolders.has(username)) {
      const { watcher } = watchFolders.get(username);
      watcher.close();
      watchFolders.delete(username);
      res.json({ message: 'Auto-sync stopped' });
    } else {
      res.status(404).json({ error: 'No auto-sync found for user' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/autosync/status', async (req, res) => {
  try {
    const { username } = req.query;
    
    if (watchFolders.has(username)) {
      const { watchPath, targetFolder } = watchFolders.get(username);
      res.json({ 
        active: true, 
        watchPath, 
        targetFolder,
        username 
      });
    } else {
      res.json({ active: false });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Share-O-Tron server running at http://0.0.0.0:${PORT}`);
  console.log('Accessible from any device on your LAN');
  console.log(`Admin panel: http://0.0.0.0:${PORT}/admin.html`);
  console.log('Enhanced Git support enabled');
  console.log('CLI Bridge API available at /api/cli/*');
  console.log('Auto-sync feature enabled');
});
