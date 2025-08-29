const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const multer = require('multer');
const cors = require('cors');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const configManager = require('./config');
const authManager = require('./auth');
const gitManager = require('./git-manager');

const app = express();
const PORT = 3000;

// Initialize config on startup
let SHARED_FOLDERS = [];
(async () => {
  await configManager.load();
  SHARED_FOLDERS = configManager.getFolders();
})();

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadPath = req.body.path || SHARED_FOLDERS[0].path;
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    cb(null, file.originalname);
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
        items.push({
          name: file,
          path: filePath,
          isDirectory: stats.isDirectory(),
          size: stats.size,
          modified: stats.mtime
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

    res.download(filePath);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/upload', authManager.requireFolderAuth.bind(authManager), upload.array('files'), (req, res) => {
  res.json({ 
    message: 'Files uploaded successfully',
    files: req.files.map(f => f.filename)
  });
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

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Share-O-Tron server running at http://0.0.0.0:${PORT}`);
  console.log('Accessible from any device on your LAN');
  console.log(`Admin panel: http://0.0.0.0:${PORT}/admin.html`);
  console.log('Enhanced Git support enabled');
  console.log('CLI Bridge API available at /api/cli/*');
});
