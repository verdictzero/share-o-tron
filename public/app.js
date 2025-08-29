let currentPath = '';
let selectedItem = null;
let sharedFolders = [];
let folderTokens = {}; // Store auth tokens for protected folders
let currentGitRepo = null;
let uploadQueue = [];
let dragCounter = 0;
let activeTransfers = 0;
let downloadQueue = [];
let currentUsername = null;

// Auto-refresh variables
let autoRefreshEnabled = false;
let autoRefreshInterval = 10000; // 10 seconds default
let autoRefreshTimer = null;
let lastRefreshTime = null;
let refreshCountdown = null;
let isRefreshing = false;
let pauseAutoRefresh = false; // For pausing during operations

async function init() {
    // Check for saved username
    currentUsername = localStorage.getItem('shareOTronUsername');
    
    if (!currentUsername) {
        showUsernameModal();
        return;
    }
    
    showUserInfo();
    await loadSharedFolders();
    await browse();
    await checkAutoSyncStatus();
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
        const owner = item.uploadedBy ? `👤 ${item.uploadedBy}` : '';
        const isOwnFile = item.uploadedBy === currentUsername;
        
        html += `
            <div class="file-item ${isOwnFile ? 'own-file' : ''}" 
                 data-path="${item.path}" 
                 data-name="${item.name}"
                 data-is-directory="${item.isDirectory}"
                 data-owner="${item.uploadedBy || ''}"
                 onclick="handleItemClick(event, this)"
                 oncontextmenu="showContextMenu(event, this)">
                <div class="file-icon">${icon}</div>
                <div class="file-name">
                    ${item.name}
                    ${owner ? `<span class="file-owner">${owner}</span>` : ''}
                </div>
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
    activeTransfers++;
    updateBeforeUnloadHandler();
    renderUploadQueue();
    updateUploadToast();
    
    // Calculate file checksum before upload
    uploadItem.checksum = await calculateFileChecksum(uploadItem.file);
    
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
    formData.append('checksum', uploadItem.checksum);
    formData.append('username', currentUsername);
    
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
                activeTransfers--;
                updateBeforeUnloadHandler();
                
                if (xhr.status === 200) {
                    const response = JSON.parse(xhr.responseText);
                    
                    // Verify checksum
                    if (response.checksum && response.checksum !== uploadItem.checksum) {
                        uploadItem.status = 'error';
                        uploadItem.error = 'Checksum mismatch - file may be corrupted';
                        showNotification(`⚠️ Checksum verification failed for ${uploadItem.displayName}`, 'error');
                    } else {
                        uploadItem.status = 'success';
                        uploadItem.progress = 100;
                        uploadItem.serverChecksum = response.checksum;
                        const icon = uploadItem.isFolder ? '📁' : '📄';
                        showNotification(`✅ ${icon} ${uploadItem.displayName} uploaded successfully (verified)`, 'success');
                    }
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
                activeTransfers--;
                updateBeforeUnloadHandler();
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
    const fileName = selectedItem.dataset.name;
    const folder = sharedFolders.find(f => path.startsWith(f.path));
    let url = `/api/download?path=${encodeURIComponent(path)}`;
    
    // Create download item for tracking
    const downloadItem = {
        id: Date.now() + Math.random(),
        name: fileName,
        path: path,
        status: 'downloading',
        progress: 0,
        startTime: Date.now()
    };
    
    downloadQueue.push(downloadItem);
    activeTransfers++;
    updateBeforeUnloadHandler();
    showDownloadProgress(downloadItem);
    
    try {
        const xhr = new XMLHttpRequest();
        xhr.responseType = 'blob';
        
        xhr.addEventListener('progress', (e) => {
            if (e.lengthComputable) {
                downloadItem.progress = Math.round((e.loaded / e.total) * 100);
                downloadItem.loaded = e.loaded;
                downloadItem.total = e.total;
                updateDownloadProgress(downloadItem);
            }
        });
        
        xhr.addEventListener('load', async () => {
            activeTransfers--;
            updateBeforeUnloadHandler();
            
            if (xhr.status === 200) {
                const blob = xhr.response;
                
                // Get checksum from response headers
                const serverChecksum = xhr.getResponseHeader('X-File-Checksum');
                
                // Calculate checksum of downloaded file
                const downloadedChecksum = await calculateBlobChecksum(blob);
                
                if (serverChecksum && serverChecksum !== downloadedChecksum) {
                    downloadItem.status = 'error';
                    downloadItem.error = 'Checksum verification failed';
                    showNotification(`⚠️ Download corrupted: ${fileName}`, 'error');
                    updateDownloadProgress(downloadItem);
                    return;
                }
                
                // Create download link
                const downloadUrl = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = downloadUrl;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(downloadUrl);
                
                downloadItem.status = 'success';
                downloadItem.progress = 100;
                showNotification(`✅ Downloaded ${fileName} (verified)`, 'success');
            } else {
                downloadItem.status = 'error';
                downloadItem.error = 'Download failed';
                showNotification(`❌ Failed to download ${fileName}`, 'error');
            }
            updateDownloadProgress(downloadItem);
            setTimeout(() => hideDownloadProgress(downloadItem), 3000);
        });
        
        xhr.addEventListener('error', () => {
            activeTransfers--;
            updateBeforeUnloadHandler();
            downloadItem.status = 'error';
            downloadItem.error = 'Network error';
            showNotification(`❌ Network error downloading ${fileName}`, 'error');
            updateDownloadProgress(downloadItem);
            setTimeout(() => hideDownloadProgress(downloadItem), 3000);
        });
        
        xhr.open('GET', url);
        
        if (folder && folderTokens[folder.path]) {
            xhr.setRequestHeader('Authorization', `Bearer ${folderTokens[folder.path]}`);
        }
        
        xhr.send();
    } catch (error) {
        activeTransfers--;
        updateBeforeUnloadHandler();
        downloadItem.status = 'error';
        downloadItem.error = error.message;
        updateDownloadProgress(downloadItem);
        setTimeout(() => hideDownloadProgress(downloadItem), 3000);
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
                    <div class="upload-progress-bar" style="width: ${item.progress}%; background: ${item.status === 'success' ? '#48bb78' : '#667eea'};"></div>
                </div>` : 
                (item.status === 'error' ? `<div style="color: #f56565; font-size: 11px;">${item.error}</div>` : '')
            }
            <div class="upload-size">
                ${formatFileSize(item.size)} ${item.progress > 0 ? '• ' + item.progress + '%' : ''}
                ${item.status === 'success' && item.serverChecksum ? ' • ✓ Verified' : ''}
            </div>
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
    
    // Add visual indicator for active upload
    if (!toast.querySelector('.upload-indicator')) {
        const indicator = document.createElement('div');
        indicator.className = 'upload-indicator';
        indicator.style.cssText = `
            width: 12px;
            height: 12px;
            background: #667eea;
            border-radius: 50%;
            margin-right: 8px;
            animation: pulse 1.5s infinite;
        `;
        toast.insertBefore(indicator, toast.firstChild);
    }
    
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
    
    @keyframes pulse {
        0%, 100% {
            opacity: 1;
            transform: scale(1);
        }
        50% {
            opacity: 0.6;
            transform: scale(1.1);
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

// Checksum calculation functions
async function calculateFileChecksum(file) {
    const buffer = await file.arrayBuffer();
    return await calculateChecksum(buffer);
}

async function calculateBlobChecksum(blob) {
    const buffer = await blob.arrayBuffer();
    return await calculateChecksum(buffer);
}

async function calculateChecksum(buffer) {
    // Fallback for browsers without crypto.subtle (Firefox on HTTP)
    if (!crypto.subtle) {
        console.log('⚠️ Using fallback checksum - crypto.subtle not available');
        let hash = 0;
        const view = new Uint8Array(buffer);
        for (let i = 0; i < view.length; i++) {
            hash = ((hash << 5) - hash + view[i]) & 0xffffffff;
        }
        return Math.abs(hash).toString(16);
    }
    
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex;
}

// Download progress UI
function showDownloadProgress(downloadItem) {
    let progressDiv = document.getElementById('downloadProgress');
    if (!progressDiv) {
        progressDiv = document.createElement('div');
        progressDiv.id = 'downloadProgress';
        progressDiv.className = 'download-progress-container';
        progressDiv.style.cssText = `
            position: fixed;
            bottom: 80px;
            right: 20px;
            background: white;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            padding: 16px;
            min-width: 300px;
            z-index: 1000;
        `;
        document.body.appendChild(progressDiv);
    }
    
    const itemDiv = document.createElement('div');
    itemDiv.id = `download-${downloadItem.id}`;
    itemDiv.className = 'download-progress-item';
    itemDiv.innerHTML = `
        <div style="display: flex; align-items: center; margin-bottom: 8px;">
            <span style="flex: 1;">📥 ${downloadItem.name}</span>
            <span class="download-status" style="font-size: 12px; color: #666;">0%</span>
        </div>
        <div style="background: #e2e8f0; border-radius: 4px; height: 6px; overflow: hidden;">
            <div class="download-bar" style="background: #667eea; height: 100%; width: 0%; transition: width 0.3s;"></div>
        </div>
        <div class="download-info" style="font-size: 11px; color: #666; margin-top: 4px;"></div>
    `;
    progressDiv.appendChild(itemDiv);
}

function updateDownloadProgress(downloadItem) {
    const itemDiv = document.getElementById(`download-${downloadItem.id}`);
    if (!itemDiv) return;
    
    const statusSpan = itemDiv.querySelector('.download-status');
    const progressBar = itemDiv.querySelector('.download-bar');
    const infoDiv = itemDiv.querySelector('.download-info');
    
    if (downloadItem.status === 'downloading') {
        statusSpan.textContent = `${downloadItem.progress}%`;
        progressBar.style.width = `${downloadItem.progress}%`;
        
        if (downloadItem.loaded && downloadItem.total) {
            const speed = calculateDownloadSpeed(downloadItem);
            infoDiv.textContent = `${formatFileSize(downloadItem.loaded)} / ${formatFileSize(downloadItem.total)} • ${speed}`;
        }
    } else if (downloadItem.status === 'success') {
        statusSpan.textContent = '✅ Complete';
        statusSpan.style.color = '#48bb78';
        progressBar.style.width = '100%';
        progressBar.style.background = '#48bb78';
        infoDiv.textContent = 'Checksum verified';
    } else if (downloadItem.status === 'error') {
        statusSpan.textContent = '❌ Failed';
        statusSpan.style.color = '#f56565';
        progressBar.style.background = '#f56565';
        infoDiv.textContent = downloadItem.error || 'Download failed';
    }
}

function hideDownloadProgress(downloadItem) {
    const itemDiv = document.getElementById(`download-${downloadItem.id}`);
    if (itemDiv) {
        itemDiv.style.animation = 'fadeOut 0.3s';
        setTimeout(() => {
            itemDiv.remove();
            
            // Remove container if no more downloads
            const progressDiv = document.getElementById('downloadProgress');
            if (progressDiv && progressDiv.children.length === 0) {
                progressDiv.remove();
            }
        }, 300);
    }
    
    // Remove from queue
    const index = downloadQueue.findIndex(item => item.id === downloadItem.id);
    if (index > -1) {
        downloadQueue.splice(index, 1);
    }
}

function calculateDownloadSpeed(downloadItem) {
    const elapsed = (Date.now() - downloadItem.startTime) / 1000;
    const speed = downloadItem.loaded / elapsed;
    return formatFileSize(speed) + '/s';
}

// Browser exit prevention and activity indicator
function updateBeforeUnloadHandler() {
    if (activeTransfers > 0) {
        window.onbeforeunload = (e) => {
            const message = 'You have active file transfers. Are you sure you want to leave?';
            e.returnValue = message;
            return message;
        };
        showActivityIndicator();
    } else {
        window.onbeforeunload = null;
        hideActivityIndicator();
    }
}

function showActivityIndicator() {
    let indicator = document.getElementById('activityIndicator');
    if (!indicator) {
        indicator = document.createElement('div');
        indicator.id = 'activityIndicator';
        indicator.className = 'activity-indicator';
        indicator.innerHTML = `
            <div class="activity-spinner"></div>
            <span id="activityText">Transferring files...</span>
        `;
        document.body.appendChild(indicator);
    }
    
    const activeUploads = uploadQueue.filter(item => item.status === 'uploading' || item.status === 'waiting').length;
    const activeDownloads = downloadQueue.filter(item => item.status === 'downloading').length;
    
    const text = document.getElementById('activityText');
    if (activeUploads > 0 && activeDownloads > 0) {
        text.textContent = `${activeUploads} uploads, ${activeDownloads} downloads`;
    } else if (activeUploads > 0) {
        text.textContent = `${activeUploads} file${activeUploads !== 1 ? 's' : ''} uploading`;
    } else if (activeDownloads > 0) {
        text.textContent = `${activeDownloads} file${activeDownloads !== 1 ? 's' : ''} downloading`;
    }
}

function hideActivityIndicator() {
    const indicator = document.getElementById('activityIndicator');
    if (indicator) {
        indicator.style.animation = 'fadeOut 0.3s';
        setTimeout(() => indicator.remove(), 300);
    }
}

// Username management functions
function showUsernameModal() {
    const modal = document.getElementById('usernameModal');
    modal.style.display = 'flex';
    
    const input = document.getElementById('usernameInput');
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            setUsername();
        }
    });
    input.focus();
}

function setUsername() {
    const input = document.getElementById('usernameInput');
    const username = input.value.trim();
    
    if (!username || username.length < 2) {
        alert('Please enter a username (at least 2 characters)');
        return;
    }
    
    // Validate username (alphanumeric + basic chars only)
    if (!/^[a-zA-Z0-9_-]+$/.test(username)) {
        alert('Username can only contain letters, numbers, underscores, and hyphens');
        return;
    }
    
    currentUsername = username;
    localStorage.setItem('shareOTronUsername', username);
    
    // Hide modal and start app
    document.getElementById('usernameModal').style.display = 'none';
    showUserInfo();
    init();
}

function showUserInfo() {
    const userInfo = document.getElementById('userInfo');
    const usernameDisplay = document.getElementById('usernameDisplay');
    
    usernameDisplay.textContent = currentUsername;
    userInfo.style.display = 'flex';
}

function logout() {
    if (activeTransfers > 0) {
        if (!confirm('You have active transfers. Are you sure you want to logout?')) {
            return;
        }
    }
    
    // Stop auto-sync if active
    stopAutoSyncSilently();
    
    localStorage.removeItem('shareOTronUsername');
    currentUsername = null;
    
    // Hide user info and show login modal
    document.getElementById('userInfo').style.display = 'none';
    showUsernameModal();
}

// Auto-sync functionality with local folder watching
let autoSyncActive = false;
let localFolderHandle = null;
let firefoxFolderFiles = null; // For Firefox folder monitoring
let syncInterval = null;
let lastSyncState = new Map(); // Track file states for rsync-style sync
let syncQueue = [];
let isSyncing = false;
let syncMethod = null; // 'filesystem-api' or 'firefox'
let syncIntervalTime = 30000; // Default 30 seconds
let localFolderName = '';

// Sync history tracking
let syncHistory = [];
const MAX_SYNC_HISTORY = 50; // Store the local folder name for server structure

async function checkAutoSyncStatus() {
    // Restore local folder name from storage
    const savedFolderName = localStorage.getItem('localFolderName');
    if (savedFolderName) {
        localFolderName = savedFolderName;
    }
    
    // Detect browser capabilities
    if ('showDirectoryPicker' in window) {
        syncMethod = 'filesystem-api';
        // Check if we have a saved folder handle in IndexedDB
        const savedHandle = await getSavedFolderHandle();
        if (savedHandle) {
            localFolderHandle = savedHandle;
            localFolderName = savedHandle.name;
            autoSyncActive = true;
            updateAutoSyncUI();
            startLocalFolderSync();
        }
    } else {
        syncMethod = 'firefox';
        // For Firefox, check if we have saved sync state
        const savedState = localStorage.getItem('autoSyncActive');
        if (savedState === 'true') {
            autoSyncActive = true;
            updateAutoSyncUI();
            if (localFolderName) {
                showNotification(`📁 Auto-sync ready: ${localFolderName} - Click to refresh`, 'info');
            } else {
                showNotification('📁 Auto-sync ready - Select folder to resume', 'info');
            }
        }
    }
}

function toggleAutoSync() {
    if (autoSyncActive) {
        if (syncMethod === 'firefox') {
            // For Firefox, re-select folder to get fresh file list
            document.getElementById('folderInput').click();
        } else {
            stopAutoSync();
        }
    } else {
        showAutoSyncModal();
    }
}

async function showAutoSyncModal() {
    if (syncMethod === 'filesystem-api') {
        // Chrome/Edge - Use File System Access API
        try {
            // Request folder access
            const dirHandle = await window.showDirectoryPicker({
                mode: 'read',
                startIn: 'documents'
            });
            
            // Request permission
            const permission = await dirHandle.requestPermission({ mode: 'read' });
            if (permission !== 'granted') {
                alert('Permission denied to access folder');
                return;
            }
            
            localFolderHandle = dirHandle;
            localFolderName = dirHandle.name;
            await saveFolderHandle(dirHandle);
            
            // Start syncing
            autoSyncActive = true;
            updateAutoSyncUI();
            startLocalFolderSync();
            
            showNotification(`🔄 Auto-sync enabled: ${dirHandle.name}`, 'success');
            
            // Don't navigate to auto-sync folder yet - wait for first sync
            // const autoSyncPath = `/${currentUsername}/__auto-sync/${dirHandle.name}`;
            // await browse(autoSyncPath);
        } catch (error) {
            if (error.name !== 'AbortError') {
                console.error('Error selecting folder:', error);
                alert('Error selecting folder: ' + error.message);
            }
        }
    } else {
        // Firefox - Use folder input
        document.getElementById('folderInput').click();
    }
}

// Firefox folder selection handler
async function handleFolderSelect(event) {
    const files = Array.from(event.target.files);
    if (files.length === 0) return;
    
    firefoxFolderFiles = files;
    autoSyncActive = true;
    localStorage.setItem('autoSyncActive', 'true');
    
    // Get folder name from first file path
    const firstPath = files[0].webkitRelativePath || files[0].name;
    localFolderName = firstPath.split('/')[0];
    localStorage.setItem('localFolderName', localFolderName);
    
    // Save Firefox files for re-sync
    saveFirefoxFiles(files);
    
    updateAutoSyncUI();
    
    showNotification(`🔄 Auto-sync enabled: ${localFolderName}`, 'success');
    if (syncMethod === 'firefox') {
        showNotification('📌 Firefox: Click Auto-Sync to refresh', 'info');
    }
    
    // Don't navigate to auto-sync folder yet - wait for first sync
    // const autoSyncPath = `/${currentUsername}/__auto-sync/${localFolderName}`;
    // await browse(autoSyncPath);
    
    // Start Firefox sync with progress
    await syncFirefoxFolder();
}

// Save/restore Firefox files for re-sync
function saveFirefoxFiles(files) {
    const fileData = files.map(file => ({
        name: file.name,
        webkitRelativePath: file.webkitRelativePath,
        size: file.size,
        lastModified: file.lastModified,
        type: file.type
    }));
    localStorage.setItem('firefoxFolderFiles', JSON.stringify(fileData));
}

function getSavedFirefoxFiles() {
    try {
        const savedData = localStorage.getItem('firefoxFolderFiles');
        if (!savedData) return null;
        
        const fileData = JSON.parse(savedData);
        // Note: We can't reconstruct File objects, so this is just for reference
        // Firefox users will need to re-select for fresh sync
        return fileData;
    } catch (error) {
        console.error('Error getting saved Firefox files:', error);
        return null;
    }
}

// Firefox folder sync with progress
async function syncFirefoxFolder() {
    if (!firefoxFolderFiles || isSyncing) return;
    
    isSyncing = true;
    const currentState = new Map();
    
    // Show sync progress
    showSyncProgress('Scanning files...', 0, 0);
    
    try {
        console.log(`🦊 Firefox sync starting - Processing ${firefoxFolderFiles.length} files for user: ${currentUsername}, folder: ${localFolderName}`);
        
        // Process all files from the folder
        for (const file of firefoxFolderFiles) {
            const relativePath = file.webkitRelativePath || file.name;
            
            // Skip hidden files
            if (file.name.startsWith('.')) continue;
            
            // Store file info
            currentState.set(relativePath, {
                name: file.name,
                size: file.size,
                modified: file.lastModified,
                file: file,
                path: relativePath
            });
        }
        
        // Compare with last state and queue changes
        const changes = detectChanges(lastSyncState, currentState);
        
        if (changes.length > 0) {
            console.log(`Detected ${changes.length} changes to sync`);
            updateSyncProgress(`Syncing ${changes.length} file(s)...`, 0, changes.length);
            
            // Process each changed file with progress
            for (let i = 0; i < changes.length; i++) {
                const change = changes[i];
                if (change.type === 'add' || change.type === 'modify') {
                    updateSyncProgress(`Syncing: ${change.name}`, i, changes.length);
                    await syncFirefoxFileToServer(change.file, change.path);
                    updateSyncProgress(`Syncing: ${change.name}`, i + 1, changes.length);
                }
            }
            
            showNotification(`✅ Synced ${changes.length} file(s)`, 'success');
        } else {
            updateSyncProgress('All files up to date', 1, 1);
            setTimeout(() => hideSyncProgress(), 1000);
        }
        
        // Update last state
        lastSyncState = currentState;
        
        // Add to sync history
        addToSyncHistory('Firefox Sync', changes.length, 'success');
        
        // Just refresh the current view after sync
        if (changes.length > 0) {
            console.log('🔄 Refreshing file view after sync');
            await browse();
        }
        
    } catch (error) {
        console.error('Firefox sync error:', error);
        showNotification('❌ Sync error: ' + error.message, 'error');
        
        // Add failed sync to history
        addToSyncHistory('Firefox Sync', 0, 'failed', error.message);
    } finally {
        isSyncing = false;
        setTimeout(() => hideSyncProgress(), 2000);
    }
}

async function syncFirefoxFileToServer(file, relativePath) {
    try {
        // Calculate checksum
        const arrayBuffer = await file.arrayBuffer();
        const checksum = await calculateChecksum(arrayBuffer);
        
        // Check if file needs syncing
        const needsSync = await checkNeedsSync(relativePath, checksum);
        
        if (!needsSync) {
            console.log(`File ${relativePath} is already in sync`);
            return;
        }
        
        // Create form data with auto-sync folder structure
        const formData = new FormData();
        formData.append('files', file);
        formData.append('username', currentUsername);
        formData.append('relativePath', relativePath);
        formData.append('checksum', checksum);
        formData.append('autoSync', 'true');
        formData.append('localFolderName', localFolderName);
        
        console.log(`📤 Uploading: user=${currentUsername}, autoSync=true, folder=${localFolderName}, path=${relativePath}`);
        
        const targetPath = currentPath || sharedFolders[0]?.path;
        formData.append('path', targetPath);
        
        // Upload file
        const response = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });
        
        if (response.ok) {
            console.log(`✅ Synced successfully: ${relativePath}`);
            showNotification(`✅ Synced: ${file.name}`, 'success');
        } else {
            console.error(`❌ Upload failed for ${relativePath}: ${response.status} ${response.statusText}`);
            console.error(`Failed to sync ${relativePath}`);
        }
        
    } catch (error) {
        console.error(`Error syncing file ${relativePath}:`, error);
    }
}

// IndexedDB for persisting folder handle
async function saveFolderHandle(handle) {
    const db = await openSyncDB();
    const tx = db.transaction(['folders'], 'readwrite');
    await tx.objectStore('folders').put({ id: 'sync-folder', handle, username: currentUsername });
}

async function getSavedFolderHandle() {
    try {
        const db = await openSyncDB();
        const tx = db.transaction(['folders'], 'readonly');
        const data = await tx.objectStore('folders').get('sync-folder');
        
        if (data && data.username === currentUsername) {
            // Verify we still have permission
            const permission = await data.handle.queryPermission({ mode: 'read' });
            if (permission === 'granted') {
                return data.handle;
            }
        }
    } catch (error) {
        console.error('Error retrieving folder handle:', error);
    }
    return null;
}

async function openSyncDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('ShareOTronSync', 1);
        
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
        
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains('folders')) {
                db.createObjectStore('folders', { keyPath: 'id' });
            }
        };
    });
}

// Start monitoring and syncing local folder (Chrome/Edge)
async function startLocalFolderSync() {
    if (!localFolderHandle) return;
    
    // Initial scan
    await scanAndSyncFolder();
    
    // Set up periodic scanning based on user setting
    if (syncIntervalTime > 0) {
        syncInterval = setInterval(async () => {
            if (!isSyncing) {
                await scanAndSyncFolder();
            }
        }, syncIntervalTime);
        
        const intervalText = document.getElementById('syncInterval').options[document.getElementById('syncInterval').selectedIndex].text;
        showNotification(`📁 Monitoring: ${localFolderName} (${intervalText})`, 'info');
    } else {
        showNotification(`📁 Manual sync: ${localFolderName}`, 'info');
    }
}

// Scan folder and sync changes (rsync-style) with progress
async function scanAndSyncFolder() {
    if (!localFolderHandle || isSyncing) return;
    
    isSyncing = true;
    const currentState = new Map();
    
    // Show sync progress
    showSyncProgress('Scanning files...', 0, 0);
    
    try {
        // Scan all files in folder
        await scanDirectory(localFolderHandle, '', currentState);
        
        // Compare with last state and queue changes
        const changes = detectChanges(lastSyncState, currentState);
        
        if (changes.length > 0) {
            console.log(`Detected ${changes.length} changes to sync`);
            updateSyncProgress(`Syncing ${changes.length} file(s)...`, 0, changes.length);
            
            // Process each changed file with progress
            for (let i = 0; i < changes.length; i++) {
                const change = changes[i];
                if (change.type === 'add' || change.type === 'modify') {
                    updateSyncProgress(`Syncing: ${change.name}`, i, changes.length);
                    await syncFileToServer(change.handle, change.path);
                    updateSyncProgress(`Syncing: ${change.name}`, i + 1, changes.length);
                }
            }
            
            showNotification(`✅ Synced ${changes.length} file(s)`, 'success');
        } else {
            updateSyncProgress('All files up to date', 1, 1);
            setTimeout(() => hideSyncProgress(), 1000);
        }
        
        // Update last state
        lastSyncState = currentState;
        
        // Add to sync history
        addToSyncHistory('Chrome/Edge Sync', changes.length, 'success');
        
        // Just refresh the current view after sync
        if (changes.length > 0) {
            console.log('🔄 Refreshing file view after sync');
            await browse();
        }
        
    } catch (error) {
        console.error('Sync error:', error);
        showNotification('❌ Sync error: ' + error.message, 'error');
        
        // Add failed sync to history
        addToSyncHistory('Chrome/Edge Sync', 0, 'failed', error.message);
    } finally {
        isSyncing = false;
        setTimeout(() => hideSyncProgress(), 2000);
    }
}

async function scanDirectory(dirHandle, path, stateMap) {
    for await (const entry of dirHandle.values()) {
        const entryPath = path ? `${path}/${entry.name}` : entry.name;
        
        if (entry.kind === 'file') {
            // Skip hidden files and system files
            if (entry.name.startsWith('.') || entry.name === 'Thumbs.db') continue;
            
            const file = await entry.getFile();
            
            // Store file info for comparison
            stateMap.set(entryPath, {
                name: entry.name,
                size: file.size,
                modified: file.lastModified,
                handle: entry,
                path: entryPath
            });
        } else if (entry.kind === 'directory') {
            // Recursively scan subdirectories
            await scanDirectory(entry, entryPath, stateMap);
        }
    }
}

function detectChanges(oldState, newState) {
    const changes = [];
    
    // Check for new or modified files
    for (const [path, newInfo] of newState) {
        const oldInfo = oldState.get(path);
        
        if (!oldInfo) {
            // New file
            changes.push({ type: 'add', ...newInfo });
        } else if (oldInfo.size !== newInfo.size || oldInfo.modified !== newInfo.modified) {
            // Modified file
            changes.push({ type: 'modify', ...newInfo });
        }
    }
    
    // Check for deleted files (optional, we're doing unidirectional sync)
    for (const [path, oldInfo] of oldState) {
        if (!newState.has(path)) {
            changes.push({ type: 'delete', path });
        }
    }
    
    return changes;
}

async function queueFileForSync(fileHandle, relativePath) {
    syncQueue.push({ fileHandle, relativePath });
}

async function processSyncQueue() {
    while (syncQueue.length > 0) {
        const item = syncQueue.shift();
        await syncFileToServer(item.fileHandle, item.relativePath);
    }
}

async function syncFileToServer(fileHandle, relativePath) {
    try {
        const file = await fileHandle.getFile();
        
        // Calculate checksum
        const arrayBuffer = await file.arrayBuffer();
        const checksum = await calculateChecksum(arrayBuffer);
        
        // Check if file needs syncing (compare with server checksum)
        const needsSync = await checkNeedsSync(relativePath, checksum);
        
        if (!needsSync) {
            console.log(`File ${relativePath} is already in sync`);
            return;
        }
        
        // Create form data with file and auto-sync structure
        const formData = new FormData();
        formData.append('files', file);
        formData.append('username', currentUsername);
        formData.append('relativePath', relativePath);
        formData.append('checksum', checksum);
        formData.append('autoSync', 'true');
        formData.append('localFolderName', localFolderName);
        
        // Determine target path (user's folder in current shared folder)
        const targetPath = currentPath || sharedFolders[0]?.path;
        formData.append('path', targetPath);
        
        // Upload file
        const response = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });
        
        if (response.ok) {
            const result = await response.json();
            console.log(`Synced: ${relativePath}`);
            showNotification(`✅ Synced: ${file.name}`, 'success');
        } else {
            console.error(`Failed to sync ${relativePath}`);
        }
        
    } catch (error) {
        console.error(`Error syncing file ${relativePath}:`, error);
    }
}

async function checkNeedsSync(relativePath, localChecksum) {
    try {
        // Check with server if file exists and matches checksum
        const response = await fetch('/api/checksync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: currentUsername,
                relativePath,
                checksum: localChecksum,
                localFolderName: localFolderName
            })
        });
        
        if (response.ok) {
            const data = await response.json();
            return data.needsSync;
        }
    } catch (error) {
        console.error('Error checking sync status:', error);
    }
    
    // If check fails, assume it needs sync
    return true;
}

async function stopAutoSync() {
    if (syncInterval) {
        clearInterval(syncInterval);
        syncInterval = null;
    }
    
    if (syncMethod === 'filesystem-api') {
        // Clear saved folder handle for Chrome/Edge
        try {
            const db = await openSyncDB();
            const tx = db.transaction(['folders'], 'readwrite');
            await tx.objectStore('folders').delete('sync-folder');
        } catch (error) {
            console.error('Error clearing folder handle:', error);
        }
        localFolderHandle = null;
    } else {
        // Clear Firefox state
        localStorage.removeItem('autoSyncActive');
        firefoxFolderFiles = null;
        
        // Clear the file input
        const folderInput = document.getElementById('folderInput');
        folderInput.value = '';
    }
    
    autoSyncActive = false;
    lastSyncState.clear();
    syncQueue = [];
    
    updateAutoSyncUI();
    showNotification('⏹️ Auto-sync stopped', 'info');
}

async function stopAutoSyncSilently() {
    if (!autoSyncActive) return;
    
    if (syncInterval) {
        clearInterval(syncInterval);
        syncInterval = null;
    }
    
    if (syncMethod === 'firefox') {
        localStorage.removeItem('autoSyncActive');
        firefoxFolderFiles = null;
    }
    
    localFolderHandle = null;
    autoSyncActive = false;
    lastSyncState.clear();
    syncQueue = [];
}

function updateAutoSyncUI() {
    const btn = document.getElementById('autoSyncBtn');
    const icon = document.getElementById('autoSyncIcon');
    const syncNowBtn = document.getElementById('syncNowBtn');
    const syncHistoryBtn = document.getElementById('syncHistoryBtn');
    const syncIntervalSelect = document.getElementById('syncInterval');
    
    if (autoSyncActive) {
        btn.classList.add('active');
        btn.style.background = '#48bb78';
        icon.textContent = '🔄';
        syncNowBtn.style.display = 'inline-block';
        syncHistoryBtn.style.display = 'inline-block';
        syncIntervalSelect.style.display = 'inline-block';
        
        if (syncMethod === 'firefox') {
            btn.title = 'Auto-sync active (Firefox mode) - Click to re-select folder';
            syncNowBtn.textContent = '🔄 Re-sync';
        } else {
            btn.title = 'Auto-sync active - Click to stop';
            syncNowBtn.textContent = '🔄 Sync Now';
        }
    } else {
        btn.classList.remove('active');
        btn.style.background = '#667eea';
        icon.textContent = '📂';
        syncNowBtn.style.display = 'none';
        syncHistoryBtn.style.display = 'none';
        syncIntervalSelect.style.display = 'none';
        
        if (syncMethod === 'firefox') {
            btn.title = 'Auto-sync inactive - Click to select folder (Firefox mode)';
        } else {
            btn.title = 'Auto-sync inactive - Click to setup';
        }
    }
}

// Sync progress UI functions
function showSyncProgress(message, current, total) {
    const progressBar = document.getElementById('syncProgressBar');
    const messageEl = document.getElementById('syncProgressMessage');
    const counterEl = document.getElementById('syncProgressCounter');
    const fillEl = document.getElementById('syncProgressFill');
    
    messageEl.textContent = message;
    counterEl.textContent = `${current}/${total}`;
    
    const percentage = total > 0 ? (current / total) * 100 : 0;
    fillEl.style.width = `${percentage}%`;
    
    progressBar.style.display = 'block';
}

function updateSyncProgress(message, current, total) {
    const messageEl = document.getElementById('syncProgressMessage');
    const counterEl = document.getElementById('syncProgressCounter');
    const fillEl = document.getElementById('syncProgressFill');
    
    if (messageEl) messageEl.textContent = message;
    if (counterEl) counterEl.textContent = `${current}/${total}`;
    
    const percentage = total > 0 ? (current / total) * 100 : 0;
    if (fillEl) fillEl.style.width = `${percentage}%`;
}

function hideSyncProgress() {
    const progressBar = document.getElementById('syncProgressBar');
    if (progressBar) {
        progressBar.style.animation = 'slideOutDown 0.3s ease';
        setTimeout(() => {
            progressBar.style.display = 'none';
            progressBar.style.animation = '';
        }, 300);
    }
}

// Manual sync trigger
async function forceSyncNow() {
    if (isSyncing) return;
    
    const syncNowBtn = document.getElementById('syncNowBtn');
    syncNowBtn.classList.add('syncing');
    syncNowBtn.disabled = true;
    
    try {
        if (syncMethod === 'filesystem-api') {
            await scanAndSyncFolder();
        } else {
            // For Firefox, trigger sync with existing files
            if (firefoxFolderFiles && localFolderName) {
                await syncFirefoxFolder();
            } else {
                document.getElementById('folderInput').click();
            }
        }
    } finally {
        syncNowBtn.classList.remove('syncing');
        syncNowBtn.disabled = false;
    }
}

// Sync interval control
function updateSyncInterval() {
    const select = document.getElementById('syncInterval');
    syncIntervalTime = parseInt(select.value);
    
    // Restart interval with new timing
    if (syncInterval) {
        clearInterval(syncInterval);
        syncInterval = null;
    }
    
    if (syncIntervalTime > 0 && autoSyncActive && syncMethod === 'filesystem-api') {
        startLocalFolderSync();
        showNotification(`🔄 Sync interval: ${select.options[select.selectedIndex].text}`, 'info');
    }
}

// Sync History Functions
function addToSyncHistory(type, fileCount, status, errorMessage = null) {
    const historyEntry = {
        id: Date.now(),
        timestamp: new Date(),
        type: type,
        fileCount: fileCount,
        status: status,
        folderName: localFolderName,
        errorMessage: errorMessage
    };
    
    syncHistory.unshift(historyEntry); // Add to beginning
    
    // Keep only last 50 entries
    if (syncHistory.length > MAX_SYNC_HISTORY) {
        syncHistory = syncHistory.slice(0, MAX_SYNC_HISTORY);
    }
    
    // Save to localStorage
    localStorage.setItem('syncHistory', JSON.stringify(syncHistory));
}

function loadSyncHistory() {
    try {
        const saved = localStorage.getItem('syncHistory');
        if (saved) {
            syncHistory = JSON.parse(saved);
        }
    } catch (error) {
        console.error('Error loading sync history:', error);
        syncHistory = [];
    }
}

function showSyncHistory() {
    const historyModal = document.getElementById('syncHistoryModal');
    const historyList = document.getElementById('syncHistoryList');
    
    if (syncHistory.length === 0) {
        historyList.innerHTML = '<div class="history-empty">No sync history yet</div>';
    } else {
        historyList.innerHTML = syncHistory.map(entry => {
            const time = new Date(entry.timestamp).toLocaleString();
            const statusIcon = entry.status === 'success' ? '✅' : entry.status === 'failed' ? '❌' : 'ℹ️';
            const statusText = entry.status === 'success' ? 
                `${entry.fileCount} file(s) synced` : 
                entry.status === 'failed' ? 
                `Failed: ${entry.errorMessage || 'Unknown error'}` : 
                'In progress';
            
            return `
                <div class="history-entry ${entry.status}">
                    <div class="history-header">
                        <span class="history-status">${statusIcon}</span>
                        <span class="history-type">${entry.type}</span>
                        <span class="history-time">${time}</span>
                    </div>
                    <div class="history-details">
                        <span class="history-folder">📁 ${entry.folderName}</span>
                        <span class="history-result">${statusText}</span>
                    </div>
                </div>
            `;
        }).join('');
    }
    
    historyModal.style.display = 'flex';
}

function hideSyncHistory() {
    document.getElementById('syncHistoryModal').style.display = 'none';
}

function clearSyncHistory() {
    if (confirm('Clear all sync history?')) {
        syncHistory = [];
        localStorage.removeItem('syncHistory');
        showSyncHistory(); // Refresh the display
    }
}

// Initialize drag and drop when page loads
document.addEventListener('DOMContentLoaded', () => {
    init();
    initDragAndDrop();
    initAutoRefresh();
    loadSyncHistory();
    
    // Add fadeOut animation
    const animStyle = document.createElement('style');
    animStyle.textContent += `
        @keyframes fadeOut {
            from { opacity: 1; transform: translateX(0); }
            to { opacity: 0; transform: translateX(20px); }
        }
    `;
    document.head.appendChild(animStyle);
});