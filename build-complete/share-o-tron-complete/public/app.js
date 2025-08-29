let currentPath = '';
let selectedItem = null;
let sharedFolders = [];
let folderTokens = {}; // Store auth tokens for protected folders
let currentGitRepo = null;
let uploadQueue = [];
let dragCounter = 0;

// Auto-refresh variables
let autoRefreshEnabled = false;
let autoRefreshInterval = 10000; // 10 seconds default
let autoRefreshTimer = null;
let lastRefreshTime = null;
let refreshCountdown = null;
let isRefreshing = false;
let pauseAutoRefresh = false; // For pausing during operations

async function init() {
    await loadSharedFolders();
    await browse();
}

async function loadSharedFolders() {
    try {
        const response = await fetch('/api/folders');
        sharedFolders = await response.json();
        
        const select = document.getElementById('folderSelect');
        select.innerHTML = '<option value="">Select Shared Folder</option>';
        
        sharedFolders.forEach(folder => {
            const option = document.createElement('option');
            option.value = folder.path;
            option.textContent = folder.name;
            select.appendChild(option);
        });
        
        if (sharedFolders.length > 0) {
            currentPath = sharedFolders[0].path;
            select.value = currentPath;
        }
    } catch (error) {
        console.error('Error loading folders:', error);
    }
}

async function switchFolder() {
    const select = document.getElementById('folderSelect');
    if (select.value) {
        currentPath = select.value;
        await browse(currentPath);
    }
}

async function browse(path = currentPath) {
    try {
        const headers = {};
        const folder = sharedFolders.find(f => path.startsWith(f.path));
        if (folder && folderTokens[folder.path]) {
            headers['Authorization'] = `Bearer ${folderTokens[folder.path]}`;
        }
        
        const response = await fetch(`/api/browse?path=${encodeURIComponent(path)}`, { headers });
        if (response.status === 401) {
            const error = await response.json();
            if (error.requireAuth) {
                showPasswordPrompt(error.folderPath);
                return;
            }
        }
        
        const data = await response.json();
        
        // Check for auth token in response
        const authToken = response.headers.get('X-Auth-Token');
        if (authToken) {
            const folder = sharedFolders.find(f => path.startsWith(f.path));
            if (folder) {
                folderTokens[folder.path] = authToken;
            }
        }
        
        currentPath = data.currentPath;
        updateBreadcrumb(currentPath);
        renderFileList(data.items, data.canGoUp);
        
        const select = document.getElementById('folderSelect');
        const matchingFolder = sharedFolders.find(f => currentPath.startsWith(f.path));
        if (matchingFolder) {
            select.value = matchingFolder.path;
        }
    } catch (error) {
        console.error('Error browsing:', error);
        document.getElementById('fileList').innerHTML = '<div class="empty-state">Error loading directory</div>';
    }
}

function updateBreadcrumb(path) {
    const breadcrumb = document.getElementById('breadcrumb');
    const parts = path.split('/').filter(p => p);
    
    let html = '';
    let currentPath = '';
    
    parts.forEach((part, index) => {
        currentPath += '/' + part;
        const fullPath = currentPath;
        html += `<span onclick="browse('${fullPath}')">${part}</span>`;
        if (index < parts.length - 1) {
            html += ' / ';
        }
    });
    
    breadcrumb.innerHTML = html || '/';
}

function renderFileList(items, canGoUp) {
    const fileList = document.getElementById('fileList');
    
    if (items.length === 0 && !canGoUp) {
        fileList.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="currentColor">
                    <path d="M10 4H4c-1.11 0-2 .89-2 2v12c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2h-8l-2-2z"/>
                </svg>
                <p>This folder is empty</p>
            </div>
        `;
        return;
    }
    
    let html = '';
    
    if (canGoUp) {
        const parentPath = currentPath.split('/').slice(0, -1).join('/');
        html += `
            <div class="file-item" onclick="browse('${parentPath}')">
                <div class="file-icon">📁</div>
                <div class="file-name">..</div>
            </div>
        `;
    }
    
    items.forEach(item => {
        const icon = item.isDirectory ? '📁' : getFileIcon(item.name);
        const size = item.isDirectory ? '' : formatSize(item.size);
        const date = new Date(item.modified).toLocaleDateString();
        
        html += `
            <div class="file-item" 
                 data-path="${item.path}" 
                 data-name="${item.name}"
                 data-is-directory="${item.isDirectory}"
                 onclick="handleItemClick(event, this)"
                 oncontextmenu="showContextMenu(event, this)">
                <div class="file-icon">${icon}</div>
                <div class="file-name">${item.name}</div>
                <div class="file-size">${size}</div>
                <div class="file-date">${date}</div>
            </div>
        `;
    });
    
    fileList.innerHTML = html;
}

function handleItemClick(event, element) {
    event.stopPropagation();
    
    document.querySelectorAll('.file-item').forEach(item => {
        item.classList.remove('selected');
    });
    
    element.classList.add('selected');
    selectedItem = element;
    
    if (element.dataset.isDirectory === 'true') {
        browse(element.dataset.path);
    }
}

function showContextMenu(event, element) {
    event.preventDefault();
    event.stopPropagation();
    
    selectedItem = element;
    element.classList.add('selected');
    
    const menu = document.getElementById('contextMenu');
    menu.style.display = 'block';
    menu.style.left = event.pageX + 'px';
    menu.style.top = event.pageY + 'px';
}

document.addEventListener('click', () => {
    document.getElementById('contextMenu').style.display = 'none';
});

async function createFolder() {
    const name = prompt('Enter folder name:');
    if (!name) return;
    
    const headers = { 'Content-Type': 'application/json' };
    const folder = sharedFolders.find(f => currentPath.startsWith(f.path));
    if (folder && folderTokens[folder.path]) {
        headers['Authorization'] = `Bearer ${folderTokens[folder.path]}`;
    }
    
    try {
        const response = await fetch('/api/create-folder', {
            method: 'POST',
            headers,
            body: JSON.stringify({ path: currentPath, name })
        });
        
        if (response.ok) {
            await browse(currentPath);
        } else {
            alert('Error creating folder');
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Error creating folder');
    }
}

async function uploadFiles() {
    const input = document.getElementById('uploadInput');
    const files = input.files;
    if (!files.length) return;
    
    // Add files to upload queue
    for (let file of files) {
        addToUploadQueue(file);
    }
    
    input.value = '';
    showUploadToast();
    processUploadQueue();
}

async function uploadFolder() {
    const input = document.getElementById('uploadFolderInput');
    const files = input.files;
    if (!files.length) return;
    
    showNotification(`📁 Uploading folder with ${files.length} files...`, 'info');
    
    // Add files to upload queue with folder structure
    for (let file of files) {
        addToUploadQueue(file, file.webkitRelativePath);
    }
    
    input.value = '';
    showUploadToast();
    processUploadQueue();
}

function toggleUploadMenu() {
    const menu = document.getElementById('uploadMenu');
    if (menu.style.display === 'none') {
        menu.style.display = 'block';
        // Close menu when clicking outside
        setTimeout(() => {
            document.addEventListener('click', closeUploadMenu);
        }, 10);
    } else {
        menu.style.display = 'none';
        document.removeEventListener('click', closeUploadMenu);
    }
}

function closeUploadMenu(e) {
    const dropdown = document.querySelector('.upload-dropdown');
    if (!dropdown.contains(e.target)) {
        document.getElementById('uploadMenu').style.display = 'none';
        document.removeEventListener('click', closeUploadMenu);
    }
}

function addToUploadQueue(file, relativePath = null) {
    const uploadItem = {
        id: Date.now() + Math.random(),
        file: file,
        name: relativePath || file.name,
        displayName: file.name,
        relativePath: relativePath,
        size: file.size,
        status: 'waiting', // waiting, uploading, success, error
        progress: 0,
        error: null,
        isFolder: !!relativePath
    };
    
    uploadQueue.push(uploadItem);
    renderUploadQueue();
    return uploadItem;
}

async function processUploadQueue() {
    const waitingItems = uploadQueue.filter(item => item.status === 'waiting');
    
    // Process uploads one at a time to avoid overwhelming the server
    for (let item of waitingItems) {
        await uploadSingleFile(item);
    }
    
    updateUploadToast();
}

async function uploadSingleFile(uploadItem) {
    uploadItem.status = 'uploading';
    renderUploadQueue();
    updateUploadToast();
    
    // Create folder structure for folder uploads
    let targetPath = currentPath;
    if (uploadItem.relativePath) {
        const pathParts = uploadItem.relativePath.split('/');
        pathParts.pop(); // Remove filename
        if (pathParts.length > 0) {
            targetPath = currentPath + '/' + pathParts.join('/');
            // Create directory structure on server
            await createDirectoryStructure(targetPath);
        }
    }
    
    const formData = new FormData();
    formData.append('path', targetPath);
    formData.append('files', uploadItem.file);
    
    const headers = {};
    const folder = sharedFolders.find(f => currentPath.startsWith(f.path));
    if (folder && folderTokens[folder.path]) {
        headers['Authorization'] = `Bearer ${folderTokens[folder.path]}`;
    }
    
    try {
        const xhr = new XMLHttpRequest();
        
        return new Promise((resolve, reject) => {
            xhr.upload.addEventListener('progress', (e) => {
                if (e.lengthComputable) {
                    uploadItem.progress = Math.round((e.loaded / e.total) * 100);
                    renderUploadQueue();
                    updateUploadToast();
                }
            });
            
            xhr.addEventListener('load', async () => {
                if (xhr.status === 200) {
                    uploadItem.status = 'success';
                    uploadItem.progress = 100;
                    const icon = uploadItem.isFolder ? '📁' : '📄';
                    showNotification(`✅ ${icon} ${uploadItem.displayName} uploaded successfully`, 'success');
                } else {
                    uploadItem.status = 'error';
                    uploadItem.error = 'Upload failed';
                    showNotification(`❌ Failed to upload ${uploadItem.displayName}`, 'error');
                }
                renderUploadQueue();
                updateUploadToast();
                
                // Refresh file list if upload was successful
                if (uploadItem.status === 'success') {
                    await browse(currentPath);
                }
                resolve();
            });
            
            xhr.addEventListener('error', () => {
                uploadItem.status = 'error';
                uploadItem.error = 'Network error';
                showNotification(`❌ Network error uploading ${uploadItem.displayName}`, 'error');
                renderUploadQueue();
                updateUploadToast();
                resolve();
            });
            
            xhr.open('POST', '/api/upload');
            
            // Set headers
            Object.keys(headers).forEach(key => {
                xhr.setRequestHeader(key, headers[key]);
            });
            
            xhr.send(formData);
        });
    } catch (error) {
        uploadItem.status = 'error';
        uploadItem.error = error.message;
        renderUploadQueue();
        updateUploadToast();
    }
}

async function createDirectoryStructure(targetPath) {
    const headers = { 'Content-Type': 'application/json' };
    const folder = sharedFolders.find(f => currentPath.startsWith(f.path));
    if (folder && folderTokens[folder.path]) {
        headers['Authorization'] = `Bearer ${folderTokens[folder.path]}`;
    }
    
    // Split path and create each directory level
    const relativePath = targetPath.replace(currentPath, '').replace(/^\//, '');
    const pathParts = relativePath.split('/');
    let buildPath = currentPath;
    
    for (const part of pathParts) {
        if (!part) continue;
        
        try {
            await fetch('/api/create-folder', {
                method: 'POST',
                headers,
                body: JSON.stringify({ path: buildPath, name: part })
            });
            buildPath += '/' + part;
        } catch (error) {
            // Directory might already exist, continue
            buildPath += '/' + part;
        }
    }
}

async function downloadFile() {
    if (!selectedItem || selectedItem.dataset.isDirectory === 'true') return;
    
    const path = selectedItem.dataset.path;
    const folder = sharedFolders.find(f => path.startsWith(f.path));
    let url = `/api/download?path=${encodeURIComponent(path)}`;
    
    if (folder && folderTokens[folder.path]) {
        // For downloads with auth, we need to use a different approach
        const response = await fetch(url, {
            headers: { 'Authorization': `Bearer ${folderTokens[folder.path]}` }
        });
        
        if (response.ok) {
            const blob = await response.blob();
            const downloadUrl = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = downloadUrl;
            a.download = selectedItem.dataset.name;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(downloadUrl);
        }
    } else {
        window.location.href = url;
    }
}

async function renameItem() {
    if (!selectedItem) return;
    
    const oldName = selectedItem.dataset.name;
    const newName = prompt('Enter new name:', oldName);
    
    if (!newName || newName === oldName) return;
    
    const headers = { 'Content-Type': 'application/json' };
    const folder = sharedFolders.find(f => selectedItem.dataset.path.startsWith(f.path));
    if (folder && folderTokens[folder.path]) {
        headers['Authorization'] = `Bearer ${folderTokens[folder.path]}`;
    }
    
    try {
        const response = await fetch('/api/rename', {
            method: 'POST',
            headers,
            body: JSON.stringify({
                oldPath: selectedItem.dataset.path,
                newName
            })
        });
        
        if (response.ok) {
            await browse(currentPath);
        } else {
            alert('Error renaming item');
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Error renaming item');
    }
}

async function deleteItem() {
    if (!selectedItem) return;
    
    const name = selectedItem.dataset.name;
    if (!confirm(`Delete "${name}"?`)) return;
    
    const headers = { 'Content-Type': 'application/json' };
    const folder = sharedFolders.find(f => selectedItem.dataset.path.startsWith(f.path));
    if (folder && folderTokens[folder.path]) {
        headers['Authorization'] = `Bearer ${folderTokens[folder.path]}`;
    }
    
    try {
        const response = await fetch('/api/delete', {
            method: 'DELETE',
            headers,
            body: JSON.stringify({ path: selectedItem.dataset.path })
        });
        
        if (response.ok) {
            await browse(currentPath);
        } else {
            alert('Error deleting item');
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Error deleting item');
    }
}

async function refreshView() {
    if (isRefreshing) return;
    
    isRefreshing = true;
    const refreshBtn = document.getElementById('refreshBtn');
    refreshBtn.classList.add('refreshing');
    refreshBtn.textContent = '';
    
    try {
        await browse(currentPath);
        updateLastRefreshTime();
    } catch (error) {
        console.error('Refresh error:', error);
    } finally {
        isRefreshing = false;
        refreshBtn.classList.remove('refreshing');
        refreshBtn.textContent = 'Refresh';
    }
}

// Auto-refresh functionality
function initAutoRefresh() {
    // Load saved preferences
    const saved = localStorage.getItem('autoRefreshSettings');
    if (saved) {
        const settings = JSON.parse(saved);
        autoRefreshEnabled = settings.enabled || false;
        autoRefreshInterval = settings.interval || 10000;
    }
    
    // Set UI state
    document.getElementById('refreshInterval').value = autoRefreshInterval;
    if (autoRefreshEnabled) {
        startAutoRefresh();
    }
    updateAutoRefreshUI();
}

function toggleAutoRefresh() {
    if (autoRefreshEnabled) {
        stopAutoRefresh();
    } else {
        startAutoRefresh();
    }
    saveAutoRefreshSettings();
}

function startAutoRefresh() {
    if (autoRefreshTimer) {
        clearInterval(autoRefreshTimer);
        clearInterval(refreshCountdown);
    }
    
    autoRefreshEnabled = true;
    let countdown = Math.floor(autoRefreshInterval / 1000);
    
    // Update countdown every second
    refreshCountdown = setInterval(() => {
        countdown--;
        updateRefreshCountdown(countdown);
        
        if (countdown <= 0) {
            countdown = Math.floor(autoRefreshInterval / 1000);
        }
    }, 1000);
    
    // Auto-refresh timer
    autoRefreshTimer = setInterval(() => {
        if (!pauseAutoRefresh && !isRefreshing && !isUploadInProgress() && !isGitOperationInProgress()) {
            refreshView();
        }
        countdown = Math.floor(autoRefreshInterval / 1000);
    }, autoRefreshInterval);
    
    updateAutoRefreshUI();
    showAutoRefreshIndicator();
    updateRefreshCountdown(countdown);
}

function stopAutoRefresh() {
    autoRefreshEnabled = false;
    if (autoRefreshTimer) {
        clearInterval(autoRefreshTimer);
        autoRefreshTimer = null;
    }
    if (refreshCountdown) {
        clearInterval(refreshCountdown);
        refreshCountdown = null;
    }
    updateAutoRefreshUI();
    hideAutoRefreshIndicator();
}

function updateRefreshInterval() {
    const newInterval = parseInt(document.getElementById('refreshInterval').value);
    if (newInterval !== autoRefreshInterval) {
        autoRefreshInterval = newInterval;
        if (autoRefreshEnabled) {
            startAutoRefresh(); // Restart with new interval
        }
        saveAutoRefreshSettings();
    }
}

function updateAutoRefreshUI() {
    const btn = document.getElementById('autoRefreshBtn');
    const icon = document.getElementById('autoRefreshIcon');
    
    if (autoRefreshEnabled) {
        btn.classList.add('active');
        icon.textContent = '▶️';
        btn.title = 'Auto-refresh enabled - Click to disable';
    } else {
        btn.classList.remove('active');
        icon.textContent = '⏸️';
        btn.title = 'Auto-refresh disabled - Click to enable';
    }
}

function saveAutoRefreshSettings() {
    localStorage.setItem('autoRefreshSettings', JSON.stringify({
        enabled: autoRefreshEnabled,
        interval: autoRefreshInterval
    }));
}

function updateLastRefreshTime() {
    lastRefreshTime = new Date();
    const timeStr = lastRefreshTime.toLocaleTimeString();
    document.getElementById('lastUpdated').innerHTML = 
        `<span class="update-time">Last updated: ${timeStr}</span>`;
}

// Smart refresh logic - pause during operations
function isUploadInProgress() {
    return uploadQueue.some(item => item.status === 'uploading' || item.status === 'waiting');
}

function isGitOperationInProgress() {
    // Check if git terminal is visible and has recent activity
    const gitTerminal = document.getElementById('gitTerminal');
    return gitTerminal && gitTerminal.style.display !== 'none';
}

function pauseAutoRefreshTemporarily(duration = 30000) {
    pauseAutoRefresh = true;
    setTimeout(() => {
        pauseAutoRefresh = false;
    }, duration);
}

// Visual indicators
function showAutoRefreshIndicator() {
    let indicator = document.getElementById('autoRefreshIndicator');
    if (!indicator) {
        indicator = document.createElement('div');
        indicator.id = 'autoRefreshIndicator';
        indicator.className = 'auto-refresh-indicator';
        indicator.innerHTML = `
            <span>🔄 Auto-refresh:</span>
            <span class="refresh-countdown" id="refreshCountdown">--</span>s
        `;
        document.body.appendChild(indicator);
    }
    indicator.classList.add('show');
}

function hideAutoRefreshIndicator() {
    const indicator = document.getElementById('autoRefreshIndicator');
    if (indicator) {
        indicator.classList.remove('show');
    }
}

function updateRefreshCountdown(seconds) {
    const countdown = document.getElementById('refreshCountdown');
    if (countdown) {
        countdown.textContent = seconds;
    }
}

function getFileIcon(filename) {
    const ext = filename.split('.').pop().toLowerCase();
    const icons = {
        'txt': '📄',
        'pdf': '📕',
        'doc': '📘',
        'docx': '📘',
        'xls': '📗',
        'xlsx': '📗',
        'ppt': '📙',
        'pptx': '📙',
        'jpg': '🖼️',
        'jpeg': '🖼️',
        'png': '🖼️',
        'gif': '🖼️',
        'mp3': '🎵',
        'mp4': '🎬',
        'avi': '🎬',
        'zip': '📦',
        'rar': '📦',
        'js': '📜',
        'html': '🌐',
        'css': '🎨',
        'json': '📋',
        'xml': '📋'
    };
    
    return icons[ext] || '📄';
}

function formatSize(bytes) {
    if (!bytes) return '';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
}

function showPasswordPrompt(folderPath) {
    const modal = document.createElement('div');
    modal.className = 'auth-modal';
    modal.innerHTML = `
        <div class="auth-modal-content">
            <h3>Password Required</h3>
            <p>This folder is password protected.</p>
            <input type="password" id="folderPassword" placeholder="Enter password" autofocus>
            <div class="auth-modal-buttons">
                <button onclick="authenticateFolder('${folderPath}')">Submit</button>
                <button onclick="closeAuthModal()">Cancel</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    
    document.getElementById('folderPassword').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            authenticateFolder(folderPath);
        }
    });
}

async function authenticateFolder(folderPath) {
    const password = document.getElementById('folderPassword').value;
    if (!password) {
        alert('Please enter a password');
        return;
    }
    
    try {
        const response = await fetch('/api/folder-auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ folderPath, password })
        });
        
        if (!response.ok) {
            alert('Invalid password');
            return;
        }
        
        const data = await response.json();
        folderTokens[folderPath] = data.token;
        
        closeAuthModal();
        browse(currentPath);
    } catch (error) {
        alert('Authentication error: ' + error.message);
    }
}

function closeAuthModal() {
    const modal = document.querySelector('.auth-modal');
    if (modal) {
        modal.remove();
    }
}

// Git operations
async function checkGitRepo() {
    const folder = sharedFolders.find(f => currentPath.startsWith(f.path));
    const headers = {};
    if (folder && folderTokens[folder.path]) {
        headers['Authorization'] = `Bearer ${folderTokens[folder.path]}`;
    }
    
    try {
        const response = await fetch(`/api/git/check?path=${encodeURIComponent(currentPath)}`, { headers });
        const data = await response.json();
        
        if (data.isGitRepo) {
            currentGitRepo = currentPath;
            showGitControls();
            loadGitStatus();
        } else {
            currentGitRepo = null;
            hideGitControls();
        }
    } catch (error) {
        currentGitRepo = null;
        hideGitControls();
    }
}

function showGitControls() {
    let gitPanel = document.getElementById('gitPanel');
    if (!gitPanel) {
        gitPanel = document.createElement('div');
        gitPanel.id = 'gitPanel';
        gitPanel.className = 'git-panel';
        gitPanel.innerHTML = `
            <div class="git-header">
                <h4>Git Repository</h4>
                <span id="gitBranch" class="git-branch"></span>
                <div class="git-auth-controls">
                    <button onclick="showGitAuth()" class="btn-small">⚙️ Auth</button>
                    <button onclick="toggleGitTerminal()" class="btn-small">💻 Terminal</button>
                </div>
            </div>
            <div class="git-controls">
                <button onclick="gitPull()">Pull</button>
                <button onclick="gitPush()">Push</button>
                <button onclick="showCommitDialog()">Commit</button>
                <button onclick="loadGitLog()">History</button>
                <button onclick="showBranchDialog()">Branch</button>
                <button onclick="gitFetch()">Fetch</button>
                <button onclick="showCloneDialog()">Clone</button>
            </div>
            <div id="gitStatus" class="git-status"></div>
            <div id="gitLog" class="git-log" style="display: none;"></div>
            <div id="gitTerminal" class="git-terminal resizable-terminal" style="display: none;">
                <div class="terminal-header">
                    <span>Git Terminal - ${currentPath}</span>
                    <div class="terminal-controls">
                        <button onclick="clearTerminal()" class="btn-small">Clear</button>
                        <button onclick="toggleTerminalSize()" class="btn-small" id="terminalSizeBtn">⛶</button>
                        <button onclick="toggleGitTerminal()" class="btn-small">×</button>
                    </div>
                </div>
                <div class="terminal-resize-handle" id="terminalResizeHandle"></div>
                <div id="terminalOutput" class="terminal-output"></div>
                <div class="terminal-input">
                    <span class="terminal-prompt">git $ </span>
                    <input type="text" id="terminalInput" placeholder="Enter git command..." onkeypress="handleTerminalInput(event)">
                    <button onclick="executeTerminalCommand()" class="btn-small">Run</button>
                </div>
            </div>
            <div id="gitAuth" class="git-auth" style="display: none;">
                <div class="git-auth-content">
                    <h5>Git Authentication</h5>
                    <div class="form-group">
                        <label>Username:</label>
                        <input type="text" id="gitUsername" placeholder="Git username">
                    </div>
                    <div class="form-group">
                        <label>Password/Token:</label>
                        <input type="password" id="gitPassword" placeholder="Password or access token">
                    </div>
                    <div class="form-group">
                        <label>SSH Key Path (optional):</label>
                        <input type="text" id="gitSshKey" placeholder="/path/to/ssh/key">
                    </div>
                    <div class="git-auth-buttons">
                        <button onclick="saveGitAuth()">Save</button>
                        <button onclick="hideGitAuth()">Cancel</button>
                    </div>
                </div>
            </div>
        `;
        document.querySelector('.toolbar').after(gitPanel);
    }
    gitPanel.style.display = 'block';
}

function hideGitControls() {
    const gitPanel = document.getElementById('gitPanel');
    if (gitPanel) {
        gitPanel.style.display = 'none';
    }
}

async function loadGitStatus() {
    const folder = sharedFolders.find(f => currentPath.startsWith(f.path));
    const headers = {};
    if (folder && folderTokens[folder.path]) {
        headers['Authorization'] = `Bearer ${folderTokens[folder.path]}`;
    }
    
    try {
        const response = await fetch(`/api/git/status?path=${encodeURIComponent(currentPath)}`, { headers });
        const data = await response.json();
        
        document.getElementById('gitBranch').textContent = data.branch;
        
        const statusDiv = document.getElementById('gitStatus');
        if (data.status) {
            const lines = data.status.split('\n').filter(line => line.trim());
            statusDiv.innerHTML = '<h5>Changes:</h5>' + lines.map(line => `<div class="git-status-line">${line}</div>`).join('');
        } else {
            statusDiv.innerHTML = '<p style="color: #48bb78;">Working directory clean</p>';
        }
    } catch (error) {
        console.error('Error loading git status:', error);
    }
}

async function gitPull() {
    const folder = sharedFolders.find(f => currentPath.startsWith(f.path));
    const headers = { 'Content-Type': 'application/json' };
    if (folder && folderTokens[folder.path]) {
        headers['Authorization'] = `Bearer ${folderTokens[folder.path]}`;
    }
    
    try {
        const response = await fetch('/api/git/pull', {
            method: 'POST',
            headers,
            body: JSON.stringify({ path: currentPath })
        });
        
        const data = await response.json();
        alert(data.output || 'Pull completed');
        loadGitStatus();
        browse(currentPath);
    } catch (error) {
        alert('Error pulling changes: ' + error.message);
    }
}

async function gitPush() {
    const folder = sharedFolders.find(f => currentPath.startsWith(f.path));
    const headers = { 'Content-Type': 'application/json' };
    if (folder && folderTokens[folder.path]) {
        headers['Authorization'] = `Bearer ${folderTokens[folder.path]}`;
    }
    
    try {
        const response = await fetch('/api/git/push', {
            method: 'POST',
            headers,
            body: JSON.stringify({ path: currentPath })
        });
        
        const data = await response.json();
        alert(data.output || 'Push completed');
        loadGitStatus();
    } catch (error) {
        alert('Error pushing changes: ' + error.message);
    }
}

function showCommitDialog() {
    const message = prompt('Enter commit message:');
    if (!message) return;
    
    const files = prompt('Enter files to commit (comma-separated, or "*" for all):');
    if (!files) return;
    
    const fileList = files === '*' ? ['.'] : files.split(',').map(f => f.trim());
    gitCommit(message, fileList);
}

async function gitCommit(message, files) {
    const folder = sharedFolders.find(f => currentPath.startsWith(f.path));
    const headers = { 'Content-Type': 'application/json' };
    if (folder && folderTokens[folder.path]) {
        headers['Authorization'] = `Bearer ${folderTokens[folder.path]}`;
    }
    
    try {
        const response = await fetch('/api/git/commit', {
            method: 'POST',
            headers,
            body: JSON.stringify({ path: currentPath, message, files })
        });
        
        const data = await response.json();
        alert(data.output || 'Commit completed');
        loadGitStatus();
    } catch (error) {
        alert('Error committing changes: ' + error.message);
    }
}

async function loadGitLog() {
    const folder = sharedFolders.find(f => currentPath.startsWith(f.path));
    const headers = {};
    if (folder && folderTokens[folder.path]) {
        headers['Authorization'] = `Bearer ${folderTokens[folder.path]}`;
    }
    
    try {
        const response = await fetch(`/api/git/log?path=${encodeURIComponent(currentPath)}`, { headers });
        const data = await response.json();
        
        const logDiv = document.getElementById('gitLog');
        logDiv.innerHTML = '<h5>Recent Commits:</h5>' + 
            data.log.split('\n').filter(line => line.trim())
                .map(line => `<div class="git-log-line">${line}</div>`).join('');
        logDiv.style.display = 'block';
        
        setTimeout(() => {
            logDiv.style.display = 'none';
        }, 10000);
    } catch (error) {
        alert('Error loading git log: ' + error.message);
    }
}

let gitAuth = { username: '', password: '', sshKey: '' };

function showGitAuth() {
    const authDiv = document.getElementById('gitAuth');
    authDiv.style.display = 'block';
    
    // Load saved auth
    document.getElementById('gitUsername').value = gitAuth.username;
    document.getElementById('gitPassword').value = gitAuth.password;
    document.getElementById('gitSshKey').value = gitAuth.sshKey;
}

function hideGitAuth() {
    document.getElementById('gitAuth').style.display = 'none';
}

function saveGitAuth() {
    gitAuth.username = document.getElementById('gitUsername').value;
    gitAuth.password = document.getElementById('gitPassword').value;
    gitAuth.sshKey = document.getElementById('gitSshKey').value;
    hideGitAuth();
    alert('Git authentication saved for this session');
}

function toggleGitTerminal() {
    const terminal = document.getElementById('gitTerminal');
    if (terminal.style.display === 'none') {
        terminal.style.display = 'block';
        document.getElementById('terminalInput').focus();
        initTerminalResize();
    } else {
        terminal.style.display = 'none';
    }
}

let terminalResizing = false;
let terminalMaximized = false;

function initTerminalResize() {
    const terminal = document.getElementById('gitTerminal');
    const resizeHandle = document.getElementById('terminalResizeHandle');
    const output = document.getElementById('terminalOutput');
    
    if (!resizeHandle) return;
    
    let startY, startHeight;
    
    resizeHandle.addEventListener('mousedown', (e) => {
        terminalResizing = true;
        startY = e.clientY;
        startHeight = parseInt(document.defaultView.getComputedStyle(output).height, 10);
        document.addEventListener('mousemove', doResize);
        document.addEventListener('mouseup', stopResize);
        document.body.style.userSelect = 'none';
        terminal.classList.add('resizing');
    });
    
    function doResize(e) {
        if (!terminalResizing) return;
        const newHeight = startHeight + (startY - e.clientY);
        if (newHeight >= 100 && newHeight <= 600) {
            output.style.height = newHeight + 'px';
        }
    }
    
    function stopResize() {
        terminalResizing = false;
        document.removeEventListener('mousemove', doResize);
        document.removeEventListener('mouseup', stopResize);
        document.body.style.userSelect = '';
        terminal.classList.remove('resizing');
        
        // Save terminal height preference
        localStorage.setItem('terminalHeight', output.style.height);
    }
    
    // Load saved terminal height
    const savedHeight = localStorage.getItem('terminalHeight');
    if (savedHeight) {
        output.style.height = savedHeight;
    }
}

function toggleTerminalSize() {
    const terminal = document.getElementById('gitTerminal');
    const output = document.getElementById('terminalOutput');
    const sizeBtn = document.getElementById('terminalSizeBtn');
    
    if (terminalMaximized) {
        // Restore to normal size
        terminal.classList.remove('maximized');
        const savedHeight = localStorage.getItem('terminalHeight') || '300px';
        output.style.height = savedHeight;
        sizeBtn.textContent = '⛶';
        sizeBtn.title = 'Maximize terminal';
        terminalMaximized = false;
    } else {
        // Maximize
        terminal.classList.add('maximized');
        output.style.height = 'calc(70vh - 120px)';
        sizeBtn.textContent = '⛷';
        sizeBtn.title = 'Restore terminal size';
        terminalMaximized = true;
    }
}

function clearTerminal() {
    document.getElementById('terminalOutput').innerHTML = '';
}

function focusTerminalInput() {
    const input = document.getElementById('terminalInput');
    if (input) {
        input.focus();
    }
}

function handleTerminalInput(event) {
    if (event.key === 'Enter') {
        executeTerminalCommand();
    }
}

async function executeTerminalCommand() {
    const input = document.getElementById('terminalInput');
    const command = input.value.trim();
    if (!command) return;
    
    // Add git prefix if not present
    const gitCommand = command.startsWith('git ') ? command : 'git ' + command;
    
    const output = document.getElementById('terminalOutput');
    output.innerHTML += `<div class="terminal-command">$ ${gitCommand}</div>`;
    
    try {
        const headers = getAuthHeaders();
        const response = await fetch('/api/git/command', {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                path: currentPath,
                command: gitCommand,
                ...gitAuth
            })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            output.innerHTML += `<div class="terminal-success">${data.stdout || 'Command completed successfully'}</div>`;
            if (data.stderr) {
                output.innerHTML += `<div class="terminal-warning">${data.stderr}</div>`;
            }
        } else {
            output.innerHTML += `<div class="terminal-error">${data.error}</div>`;
            if (data.details) {
                output.innerHTML += `<div class="terminal-error-details">${data.details}</div>`;
            }
        }
    } catch (error) {
        output.innerHTML += `<div class="terminal-error">Error: ${error.message}</div>`;
    }
    
    input.value = '';
    output.scrollTop = output.scrollHeight;
    
    // Auto-scroll to bottom
    setTimeout(() => {
        output.scrollTop = output.scrollHeight;
    }, 100);
    
    // Refresh git status after command
    loadGitStatus();
}

function showBranchDialog() {
    const action = prompt('Branch action (create/switch/list):', 'list');
    if (!action) return;
    
    if (action === 'list') {
        listBranches();
    } else if (action === 'create') {
        const branchName = prompt('New branch name:');
        if (branchName) {
            const fromBranch = prompt('Create from branch (optional):');
            createBranch(branchName, fromBranch);
        }
    } else if (action === 'switch') {
        const branchName = prompt('Switch to branch:');
        if (branchName) {
            switchBranch(branchName);
        }
    }
}

async function createBranch(branchName, fromBranch) {
    try {
        const headers = getAuthHeaders();
        const response = await fetch('/api/git/branch', {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                path: currentPath,
                action: 'create',
                branchName,
                fromBranch
            })
        });
        
        const data = await response.json();
        if (response.ok) {
            alert(`Branch '${branchName}' created successfully`);
            loadGitStatus();
        } else {
            alert(`Error creating branch: ${data.error}`);
        }
    } catch (error) {
        alert('Error creating branch: ' + error.message);
    }
}

async function switchBranch(branchName) {
    try {
        const headers = getAuthHeaders();
        const response = await fetch('/api/git/branch', {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                path: currentPath,
                action: 'switch',
                branchName
            })
        });
        
        const data = await response.json();
        if (response.ok) {
            alert(`Switched to branch '${branchName}'`);
            loadGitStatus();
        } else {
            alert(`Error switching branch: ${data.error}`);
        }
    } catch (error) {
        alert('Error switching branch: ' + error.message);
    }
}

async function listBranches() {
    try {
        const headers = getAuthHeaders();
        const response = await fetch(`/api/git/branches?path=${encodeURIComponent(currentPath)}&includeRemote=true`, { headers });
        const data = await response.json();
        
        if (response.ok) {
            alert(`Branches:\n${data.stdout}`);
        } else {
            alert(`Error listing branches: ${data.error}`);
        }
    } catch (error) {
        alert('Error listing branches: ' + error.message);
    }
}

function showCloneDialog() {
    const url = prompt('Repository URL to clone:');
    if (!url) return;
    
    const targetName = prompt('Target directory name:', url.split('/').pop().replace('.git', ''));
    if (!targetName) return;
    
    const targetPath = currentPath + '/' + targetName;
    cloneRepository(url, targetPath);
}

async function cloneRepository(url, targetPath) {
    try {
        const adminToken = localStorage.getItem('adminToken');
        if (!adminToken) {
            alert('Admin authentication required for cloning');
            return;
        }
        
        const response = await fetch('/api/git/clone', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`
            },
            body: JSON.stringify({
                url,
                targetPath,
                ...gitAuth
            })
        });
        
        const data = await response.json();
        if (response.ok) {
            alert('Repository cloned successfully!');
            browse(currentPath);
        } else {
            alert(`Error cloning repository: ${data.error}`);
        }
    } catch (error) {
        alert('Error cloning repository: ' + error.message);
    }
}

// Update existing git functions to use authentication
async function gitFetch() {
    try {
        const headers = getAuthHeaders();
        const response = await fetch('/api/git/fetch', {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                path: currentPath,
                remote: 'origin',
                ...gitAuth
            })
        });
        
        const data = await response.json();
        if (response.ok) {
            alert(data.stdout || 'Fetch completed');
            loadGitStatus();
        } else {
            alert(`Error fetching: ${data.error}`);
        }
    } catch (error) {
        alert('Error fetching: ' + error.message);
    }
}

function getAuthHeaders() {
    const headers = {};
    const folder = sharedFolders.find(f => currentPath.startsWith(f.path));
    if (folder && folderTokens[folder.path]) {
        headers['Authorization'] = `Bearer ${folderTokens[folder.path]}`;
    }
    return headers;
}

// Update existing git functions to include authentication
const originalGitPull = gitPull;
gitPull = async function() {
    try {
        const headers = getAuthHeaders();
        const response = await fetch('/api/git/pull', {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                path: currentPath,
                ...gitAuth
            })
        });
        
        const data = await response.json();
        if (response.ok) {
            alert(data.stdout || 'Pull completed');
            loadGitStatus();
            browse(currentPath);
        } else {
            alert(`Error pulling: ${data.error}`);
        }
    } catch (error) {
        alert('Error pulling changes: ' + error.message);
    }
};

const originalGitPush = gitPush;
gitPush = async function() {
    try {
        const headers = getAuthHeaders();
        const response = await fetch('/api/git/push', {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                path: currentPath,
                ...gitAuth
            })
        });
        
        const data = await response.json();
        if (response.ok) {
            alert(data.stdout || 'Push completed');
            loadGitStatus();
        } else {
            alert(`Error pushing: ${data.error}`);
        }
    } catch (error) {
        alert('Error pushing changes: ' + error.message);
    }
};

// Drag and drop functionality
function initDragAndDrop() {
    const fileList = document.getElementById('fileList');
    const dropOverlay = document.getElementById('dropOverlay');
    
    // Prevent default drag behaviors on the whole document
    document.addEventListener('dragenter', (e) => {
        e.preventDefault();
        dragCounter++;
        if (dragCounter === 1) {
            dropOverlay.style.display = 'flex';
        }
    });
    
    document.addEventListener('dragleave', (e) => {
        e.preventDefault();
        dragCounter--;
        if (dragCounter === 0) {
            dropOverlay.style.display = 'none';
            fileList.classList.remove('drag-over');
        }
    });
    
    document.addEventListener('dragover', (e) => {
        e.preventDefault();
    });
    
    document.addEventListener('drop', (e) => {
        e.preventDefault();
        dragCounter = 0;
        dropOverlay.style.display = 'none';
        fileList.classList.remove('drag-over');
        
        const files = Array.from(e.dataTransfer.files);
        if (files.length > 0) {
            handleDroppedFiles(files);
        }
    });
    
    // File list specific drag events
    fileList.addEventListener('dragenter', (e) => {
        e.preventDefault();
        fileList.classList.add('drag-over');
    });
    
    fileList.addEventListener('dragleave', (e) => {
        e.preventDefault();
        if (!fileList.contains(e.relatedTarget)) {
            fileList.classList.remove('drag-over');
        }
    });
}

function handleDroppedFiles(files) {
    files.forEach(file => addToUploadQueue(file));
    showUploadToast();
    processUploadQueue();
}

// Upload UI functions
function renderUploadQueue() {
    const queue = document.getElementById('uploadQueue');
    if (uploadQueue.length === 0) {
        queue.innerHTML = '<div style="text-align: center; color: #666; padding: 20px;">No uploads</div>';
        return;
    }
    
    queue.innerHTML = uploadQueue.map(item => `
        <div class="upload-item">
            <div class="upload-item-name">
                ${item.isFolder ? '📁' : '📄'} ${item.name}
                <span class="upload-status ${item.status}">${getStatusText(item.status)}</span>
            </div>
            ${item.status === 'uploading' || item.status === 'success' ? 
                `<div class="upload-progress">
                    <div class="upload-progress-bar" style="width: ${item.progress}%"></div>
                </div>` : 
                (item.status === 'error' ? `<div style="color: #f56565; font-size: 11px;">${item.error}</div>` : '')
            }
            <div class="upload-size">${formatFileSize(item.size)} ${item.progress > 0 ? '• ' + item.progress + '%' : ''}</div>
        </div>
    `).join('');
}

function getStatusText(status) {
    const statusMap = {
        'waiting': 'Waiting',
        'uploading': 'Uploading',
        'success': 'Complete',
        'error': 'Failed'
    };
    return statusMap[status] || status;
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function showUploadToast() {
    const toast = document.getElementById('uploadToast');
    toast.style.display = 'flex';
    updateUploadToast();
}

function hideUploadToast() {
    document.getElementById('uploadToast').style.display = 'none';
}

function updateUploadToast() {
    const message = document.getElementById('toastMessage');
    const progressBar = document.getElementById('toastProgressBar');
    
    const totalFiles = uploadQueue.length;
    const completedFiles = uploadQueue.filter(item => item.status === 'success' || item.status === 'error').length;
    const uploadingFiles = uploadQueue.filter(item => item.status === 'uploading').length;
    
    if (totalFiles === 0) {
        hideUploadToast();
        return;
    }
    
    const overallProgress = totalFiles > 0 ? (completedFiles / totalFiles) * 100 : 0;
    progressBar.style.width = overallProgress + '%';
    
    if (uploadingFiles > 0) {
        message.textContent = `Uploading ${uploadingFiles} file${uploadingFiles !== 1 ? 's' : ''}... (${completedFiles}/${totalFiles} complete)`;
    } else if (completedFiles === totalFiles) {
        message.textContent = `Upload complete! (${completedFiles} file${completedFiles !== 1 ? 's' : ''})`;
        setTimeout(hideUploadToast, 3000);
    } else {
        message.textContent = `${totalFiles - completedFiles} file${totalFiles - completedFiles !== 1 ? 's' : ''} waiting...`;
    }
}

function showUploadPanel() {
    document.getElementById('uploadPanel').style.display = 'block';
    renderUploadQueue();
}

function hideUploadPanel() {
    document.getElementById('uploadPanel').style.display = 'none';
}

function clearCompletedUploads() {
    uploadQueue = uploadQueue.filter(item => item.status === 'uploading' || item.status === 'waiting');
    renderUploadQueue();
    updateUploadToast();
}

function showNotification(message, type = 'info') {
    // Simple notification system
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.textContent = message;
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: ${type === 'success' ? '#48bb78' : type === 'error' ? '#f56565' : '#667eea'};
        color: white;
        padding: 12px 24px;
        border-radius: 6px;
        z-index: 2000;
        font-size: 14px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.2);
        animation: slideInDown 0.3s ease;
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.style.animation = 'slideOutUp 0.3s ease';
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 300);
    }, 3000);
}

// Add CSS animations for notifications
const style = document.createElement('style');
style.textContent = `
    @keyframes slideInDown {
        from {
            opacity: 0;
            transform: translate(-50%, -20px);
        }
        to {
            opacity: 1;
            transform: translate(-50%, 0);
        }
    }
    
    @keyframes slideOutUp {
        from {
            opacity: 1;
            transform: translate(-50%, 0);
        }
        to {
            opacity: 0;
            transform: translate(-50%, -20px);
        }
    }
`;
document.head.appendChild(style);

// Override browse to check for git repos
const originalBrowse = browse;
browse = async function(path = currentPath) {
    await originalBrowse(path);
    checkGitRepo();
};

// Override upload and git functions to handle auto-refresh pausing
const originalUploadSingleFile = uploadSingleFile;
uploadSingleFile = async function(uploadItem) {
    pauseAutoRefreshTemporarily(60000); // Pause for 1 minute during uploads
    return originalUploadSingleFile.call(this, uploadItem);
};

const originalExecuteTerminalCommand = executeTerminalCommand;
executeTerminalCommand = async function() {
    pauseAutoRefreshTemporarily(30000); // Pause for 30 seconds during git operations
    return originalExecuteTerminalCommand.call(this);
};

// Override browse to update refresh time
const originalOriginalBrowse = originalBrowse;
browse = async function(path = currentPath) {
    await originalOriginalBrowse(path);
    checkGitRepo();
    if (!isRefreshing) {
        updateLastRefreshTime();
    }
};

// Initialize drag and drop when page loads
document.addEventListener('DOMContentLoaded', () => {
    init();
    initDragAndDrop();
    initAutoRefresh();
});