let adminToken = localStorage.getItem('adminToken');

async function checkAdminSetup() {
    try {
        const response = await fetch('/api/admin/check');
        const data = await response.json();
        
        if (!data.configured) {
            document.getElementById('setupMessage').style.display = 'block';
        }
    } catch (error) {
        console.error('Error checking admin setup:', error);
    }
}

async function login() {
    const password = document.getElementById('password').value;
    if (!password) {
        alert('Please enter a password');
        return;
    }

    try {
        const response = await fetch('/api/admin/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password })
        });

        if (!response.ok) {
            throw new Error('Invalid password');
        }

        const data = await response.json();
        adminToken = data.token;
        localStorage.setItem('adminToken', adminToken);

        if (data.firstTimeSetup) {
            alert('Admin password set successfully!');
        }

        showAdminPanel();
    } catch (error) {
        alert(error.message);
    }
}

function showAdminPanel() {
    document.getElementById('loginContainer').style.display = 'none';
    document.getElementById('adminPanel').style.display = 'block';
    loadFolders();
    loadGitConfig();
}

function logout() {
    adminToken = null;
    localStorage.removeItem('adminToken');
    document.getElementById('loginContainer').style.display = 'block';
    document.getElementById('adminPanel').style.display = 'none';
    document.getElementById('password').value = '';
}

async function loadFolders() {
    try {
        const response = await fetch('/api/admin/config', {
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });

        if (!response.ok) {
            if (response.status === 401) {
                logout();
                return;
            }
            throw new Error('Failed to load folders');
        }

        const data = await response.json();
        renderFolders(data.folders);
    } catch (error) {
        alert('Error loading folders: ' + error.message);
    }
}

function renderFolders(folders) {
    const container = document.getElementById('foldersList');
    
    if (folders.length === 0) {
        container.innerHTML = '<p style="color: #666;">No shared folders configured</p>';
        return;
    }

    container.innerHTML = folders.map(folder => `
        <div class="folder-item">
            <div class="folder-info">
                <div class="folder-name">
                    ${folder.name}
                    ${folder.requireAuth ? '<span class="auth-badge">🔒 Protected</span>' : ''}
                </div>
                <div class="folder-path">${folder.path}</div>
            </div>
            <div class="folder-actions">
                <button class="btn-small btn-password" onclick="setFolderPassword('${folder.path}', '${folder.name}', ${folder.requireAuth})">
                    ${folder.requireAuth ? 'Change Password' : 'Set Password'}
                </button>
                <button class="btn-small btn-remove" onclick="removeFolder('${folder.path}', '${folder.name}')">
                    Remove
                </button>
            </div>
        </div>
    `).join('');
}

async function addFolder() {
    const name = document.getElementById('newFolderName').value;
    const path = document.getElementById('newFolderPath').value;

    if (!name || !path) {
        alert('Please enter both name and path');
        return;
    }

    try {
        const response = await fetch('/api/admin/folder', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`
            },
            body: JSON.stringify({ name, path })
        });

        if (!response.ok) {
            throw new Error('Failed to add folder');
        }

        document.getElementById('newFolderName').value = '';
        document.getElementById('newFolderPath').value = '';
        loadFolders();
    } catch (error) {
        alert('Error adding folder: ' + error.message);
    }
}

async function removeFolder(path, name) {
    if (!confirm(`Remove shared folder "${name}"?`)) {
        return;
    }

    try {
        const response = await fetch('/api/admin/folder', {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`
            },
            body: JSON.stringify({ path })
        });

        if (!response.ok) {
            throw new Error('Failed to remove folder');
        }

        loadFolders();
    } catch (error) {
        alert('Error removing folder: ' + error.message);
    }
}

async function setFolderPassword(path, name, hasPassword) {
    const message = hasPassword 
        ? `Enter new password for "${name}" (leave empty to remove password):` 
        : `Set password for "${name}":`;
    
    const password = prompt(message);
    
    if (password === null) return; // User cancelled

    try {
        const response = await fetch('/api/admin/folder-password', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`
            },
            body: JSON.stringify({ path, password })
        });

        if (!response.ok) {
            throw new Error('Failed to set folder password');
        }

        alert(password ? 'Password set successfully' : 'Password removed');
        loadFolders();
    } catch (error) {
        alert('Error setting folder password: ' + error.message);
    }
}

async function changeAdminPassword() {
    const newPassword = document.getElementById('newAdminPassword').value;
    
    if (!newPassword) {
        alert('Please enter a new password');
        return;
    }

    if (!confirm('Are you sure you want to change the admin password?')) {
        return;
    }

    try {
        const response = await fetch('/api/admin/change-password', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`
            },
            body: JSON.stringify({ newPassword })
        });

        if (!response.ok) {
            throw new Error('Failed to change password');
        }

        alert('Admin password changed successfully. Please log in again.');
        logout();
    } catch (error) {
        alert('Error changing password: ' + error.message);
    }
}

async function saveGitConfig() {
    const userName = document.getElementById('gitUserName').value;
    const userEmail = document.getElementById('gitUserEmail').value;
    const sshKey = document.getElementById('defaultSshKey').value;

    if (!userName || !userEmail) {
        alert('Please enter both user name and email');
        return;
    }

    try {
        // This would require a new API endpoint to save git config globally
        // For now, we'll just show a success message and store in localStorage
        localStorage.setItem('gitConfig', JSON.stringify({
            userName,
            userEmail,
            sshKey
        }));
        
        alert('Git configuration saved successfully!');
    } catch (error) {
        alert('Error saving Git configuration: ' + error.message);
    }
}

// Load git config on admin panel load
function loadGitConfig() {
    try {
        const gitConfig = localStorage.getItem('gitConfig');
        if (gitConfig) {
            const config = JSON.parse(gitConfig);
            document.getElementById('gitUserName').value = config.userName || '';
            document.getElementById('gitUserEmail').value = config.userEmail || '';
            document.getElementById('defaultSshKey').value = config.sshKey || '';
        }
    } catch (error) {
        console.error('Error loading git config:', error);
    }
}

// Check if already logged in
if (adminToken) {
    fetch('/api/admin/config', {
        headers: { 'Authorization': `Bearer ${adminToken}` }
    }).then(response => {
        if (response.ok) {
            showAdminPanel();
        } else {
            logout();
        }
    }).catch(() => {
        logout();
    });
}

// Maintenance functions
async function performMaintenance(operation) {
    const outputDiv = document.getElementById('maintenanceOutput');
    outputDiv.style.display = 'block';
    outputDiv.textContent = `Starting ${operation} operation...\n`;
    
    // Disable all maintenance buttons during operation
    const buttons = document.querySelectorAll('[onclick^="performMaintenance"]');
    buttons.forEach(btn => btn.disabled = true);
    
    try {
        const response = await fetch('/api/admin/maintenance', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`
            },
            body: JSON.stringify({ operation })
        });
        
        if (!response.ok) {
            throw new Error(`Maintenance operation failed: ${response.statusText}`);
        }
        
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            
            const chunk = decoder.decode(value);
            outputDiv.textContent += chunk;
            outputDiv.scrollTop = outputDiv.scrollHeight;
        }
        
        // Special handling for restart operations
        if (operation === 'restart' || operation === 'quick' || operation === 'full') {
            outputDiv.textContent += '\n⏳ Server is restarting, page will reload automatically...\n';
            
            // Wait a bit then try to reconnect
            setTimeout(() => {
                checkServerConnection();
            }, 5000);
        }
        
    } catch (error) {
        outputDiv.textContent += `\n❌ Error: ${error.message}\n`;
    } finally {
        // Re-enable buttons
        buttons.forEach(btn => btn.disabled = false);
    }
}

async function checkServerConnection() {
    const outputDiv = document.getElementById('maintenanceOutput');
    let attempts = 0;
    const maxAttempts = 20;
    
    const checkConnection = async () => {
        attempts++;
        try {
            const response = await fetch('/api/admin/config', {
                headers: { 'Authorization': `Bearer ${adminToken}` }
            });
            
            if (response.ok) {
                outputDiv.textContent += `\n✅ Server is back online! Reloading page...\n`;
                setTimeout(() => {
                    window.location.reload();
                }, 2000);
                return;
            }
        } catch (error) {
            // Server not ready yet
        }
        
        if (attempts < maxAttempts) {
            outputDiv.textContent += `\n⏳ Checking connection (${attempts}/${maxAttempts})...\n`;
            outputDiv.scrollTop = outputDiv.scrollHeight;
            setTimeout(checkConnection, 2000);
        } else {
            outputDiv.textContent += `\n⚠️ Server restart taking longer than expected. Please refresh the page manually.\n`;
        }
    };
    
    checkConnection();
}

async function showMaintenanceLogs() {
    const outputDiv = document.getElementById('maintenanceOutput');
    outputDiv.style.display = 'block';
    outputDiv.textContent = 'Loading maintenance logs...\n';
    
    try {
        const response = await fetch('/api/admin/maintenance-logs', {
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        
        if (!response.ok) {
            throw new Error('Failed to load logs');
        }
        
        const logs = await response.text();
        outputDiv.textContent = logs || 'No maintenance logs found.\n';
        outputDiv.scrollTop = outputDiv.scrollHeight;
        
    } catch (error) {
        outputDiv.textContent = `Error loading logs: ${error.message}\n`;
    }
}

// Check if this is first time setup
checkAdminSetup();