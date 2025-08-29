const { exec, spawn } = require('child_process');
const { promisify } = require('util');
const path = require('path');
const fs = require('fs').promises;
const configManager = require('./config');

const execAsync = promisify(exec);

class GitManager {
  constructor() {
    this.credentials = new Map(); // Store credentials temporarily
  }

  async ensureGitConfig(repoPath) {
    // Set default git config if not set
    try {
      const { stdout: userName } = await execAsync('git config user.name', { cwd: repoPath });
      if (!userName.trim()) {
        await execAsync('git config user.name "Share-O-Tron User"', { cwd: repoPath });
      }
    } catch (error) {
      await execAsync('git config user.name "Share-O-Tron User"', { cwd: repoPath });
    }

    try {
      const { stdout: userEmail } = await execAsync('git config user.email', { cwd: repoPath });
      if (!userEmail.trim()) {
        await execAsync('git config user.email "shareotron@localhost"', { cwd: repoPath });
      }
    } catch (error) {
      await execAsync('git config user.email "shareotron@localhost"', { cwd: repoPath });
    }
  }

  async executeGitCommand(command, repoPath, options = {}) {
    const { username, password, sshKey } = options;
    
    // Prepare environment variables for authentication
    const env = { ...process.env };
    
    if (username && password) {
      // For HTTPS authentication
      const authUrl = command.match(/https:\/\/[^\s]+/);
      if (authUrl) {
        const url = new URL(authUrl[0]);
        url.username = username;
        url.password = password;
        command = command.replace(authUrl[0], url.toString());
      }
    }
    
    if (sshKey) {
      // For SSH key authentication
      env.GIT_SSH_COMMAND = `ssh -i "${sshKey}" -o StrictHostKeyChecking=no`;
    }

    return new Promise((resolve, reject) => {
      const child = exec(command, { 
        cwd: repoPath, 
        env,
        maxBuffer: 1024 * 1024 // 1MB buffer
      }, (error, stdout, stderr) => {
        if (error) {
          reject({ error: error.message, stdout, stderr });
        } else {
          resolve({ stdout, stderr });
        }
      });
      
      // Handle interactive prompts (like passwords)
      if (username && password) {
        child.stdin?.write(`${password}\n`);
      }
    });
  }

  async clone(url, targetPath, options = {}) {
    await this.ensureDirectoryExists(path.dirname(targetPath));
    const command = `git clone "${url}" "${targetPath}"`;
    return this.executeGitCommand(command, process.cwd(), options);
  }

  async pull(repoPath, options = {}) {
    await this.ensureGitConfig(repoPath);
    return this.executeGitCommand('git pull', repoPath, options);
  }

  async push(repoPath, options = {}) {
    await this.ensureGitConfig(repoPath);
    const branch = options.branch || 'HEAD';
    const remote = options.remote || 'origin';
    return this.executeGitCommand(`git push ${remote} ${branch}`, repoPath, options);
  }

  async commit(repoPath, message, files = ['.'], options = {}) {
    await this.ensureGitConfig(repoPath);
    
    // Add files
    for (const file of files) {
      await this.executeGitCommand(`git add "${file}"`, repoPath);
    }
    
    // Commit
    return this.executeGitCommand(`git commit -m "${message}"`, repoPath, options);
  }

  async status(repoPath) {
    const results = await Promise.all([
      this.executeGitCommand('git status --porcelain', repoPath),
      this.executeGitCommand('git branch --show-current', repoPath),
      this.executeGitCommand('git remote -v', repoPath).catch(() => ({ stdout: '', stderr: '' }))
    ]);

    return {
      status: results[0].stdout,
      branch: results[1].stdout.trim(),
      remotes: results[2].stdout,
      error: results[0].stderr || results[1].stderr
    };
  }

  async log(repoPath, count = 10) {
    const command = `git log --oneline -${count} --graph --decorate`;
    return this.executeGitCommand(command, repoPath);
  }

  async branches(repoPath, includeRemote = false) {
    const command = includeRemote ? 'git branch -a' : 'git branch';
    return this.executeGitCommand(command, repoPath);
  }

  async createBranch(repoPath, branchName, fromBranch = null) {
    const command = fromBranch 
      ? `git checkout -b "${branchName}" "${fromBranch}"`
      : `git checkout -b "${branchName}"`;
    return this.executeGitCommand(command, repoPath);
  }

  async switchBranch(repoPath, branchName) {
    return this.executeGitCommand(`git checkout "${branchName}"`, repoPath);
  }

  async merge(repoPath, branchName, options = {}) {
    const noFf = options.noFastForward ? '--no-ff' : '';
    return this.executeGitCommand(`git merge ${noFf} "${branchName}"`, repoPath);
  }

  async addRemote(repoPath, name, url) {
    return this.executeGitCommand(`git remote add "${name}" "${url}"`, repoPath);
  }

  async removeRemote(repoPath, name) {
    return this.executeGitCommand(`git remote remove "${name}"`, repoPath);
  }

  async fetch(repoPath, remote = 'origin', options = {}) {
    return this.executeGitCommand(`git fetch ${remote}`, repoPath, options);
  }

  async diff(repoPath, file = null, staged = false) {
    const stageFlag = staged ? '--staged' : '';
    const fileArg = file ? `"${file}"` : '';
    return this.executeGitCommand(`git diff ${stageFlag} ${fileArg}`, repoPath);
  }

  async reset(repoPath, target = 'HEAD', hard = false) {
    const hardFlag = hard ? '--hard' : '';
    return this.executeGitCommand(`git reset ${hardFlag} ${target}`, repoPath);
  }

  async stash(repoPath, message = null, action = 'push') {
    let command = `git stash ${action}`;
    if (action === 'push' && message) {
      command += ` -m "${message}"`;
    }
    return this.executeGitCommand(command, repoPath);
  }

  async tag(repoPath, tagName, message = null, commit = 'HEAD') {
    let command = `git tag`;
    if (tagName) {
      command += ` "${tagName}"`;
      if (message) {
        command += ` -m "${message}"`;
      }
      command += ` ${commit}`;
    }
    return this.executeGitCommand(command, repoPath);
  }

  async isGitRepo(repoPath) {
    try {
      await this.executeGitCommand('git rev-parse --git-dir', repoPath);
      return true;
    } catch (error) {
      return false;
    }
  }

  async init(repoPath, bare = false) {
    await this.ensureDirectoryExists(repoPath);
    const bareFlag = bare ? '--bare' : '';
    return this.executeGitCommand(`git init ${bareFlag}`, repoPath);
  }

  async ensureDirectoryExists(dirPath) {
    try {
      await fs.mkdir(dirPath, { recursive: true });
    } catch (error) {
      if (error.code !== 'EEXIST') {
        throw error;
      }
    }
  }

  // Advanced Git operations
  async rebase(repoPath, branch, options = {}) {
    const interactive = options.interactive ? '-i' : '';
    return this.executeGitCommand(`git rebase ${interactive} ${branch}`, repoPath);
  }

  async cherry_pick(repoPath, commitHash) {
    return this.executeGitCommand(`git cherry-pick ${commitHash}`, repoPath);
  }

  async blame(repoPath, file) {
    return this.executeGitCommand(`git blame "${file}"`, repoPath);
  }

  async show(repoPath, commitHash) {
    return this.executeGitCommand(`git show ${commitHash}`, repoPath);
  }

  // Execute any git command directly
  async executeRawCommand(repoPath, command, options = {}) {
    // Security: Only allow git commands
    if (!command.trim().startsWith('git ')) {
      throw new Error('Only git commands are allowed');
    }
    
    return this.executeGitCommand(command, repoPath, options);
  }
}

module.exports = new GitManager();