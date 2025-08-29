# Share-O-Tron v1.0.0 Distribution

## Package Contents

### Main Package
- **share-o-tron-v1.0.0.tar.gz** - Universal package (Linux/macOS/Windows WSL)
- **share-o-tron-v1.0.0.zip** - Universal package (Windows friendly)

### Platform-Specific Packages
- **linux-share-o-tron-v1.0.0.tar.gz** - Linux optimized package
- **macos-share-o-tron-v1.0.0.tar.gz** - macOS optimized package

## Installation Methods

### Quick Install (Linux/macOS)
```bash
curl -fsSL https://raw.githubusercontent.com/user/share-o-tron/main/install.sh | bash
```

### Download and Install
```bash
wget https://github.com/user/share-o-tron/releases/download/v1.0.0/share-o-tron-v1.0.0.tar.gz
tar -xzf share-o-tron-v1.0.0.tar.gz
cd share-o-tron
./install.sh
```

### Manual Installation
1. Extract package
2. Install Node.js 18+
3. Run `npm install --production`
4. Execute `./start_server.sh`

## Package Verification

Verify package integrity using SHA256:
```bash
sha256sum -c SHA256SUMS
```

## System Requirements

- **Operating System**: Linux, macOS, Windows (WSL2)
- **Node.js**: 18.0.0 or higher
- **Memory**: 512MB minimum, 2GB recommended
- **Storage**: 100MB for application, additional for shared files
- **Network**: Port 3000 (configurable)

## Features

✅ Web-based file manager  
✅ Git integration with web terminal  
✅ Remote CLI tool for Git operations  
✅ Password protection and authentication  
✅ Auto-refresh and real-time updates  
✅ Drag & drop file/folder uploads  
✅ Network file sharing  
✅ Responsive design  

## Distribution Package Details

Generated on: Fri Aug 22 11:15:12 AM EDT 2025
Package version: 1.0.0
Build system: Linux AXIONCORE 6.8.0-71-generic #71-Ubuntu SMP PREEMPT_DYNAMIC Tue Jul 22 16:52:38 UTC 2025 x86_64 x86_64 x86_64 GNU/Linux
Node.js version: v18.19.1

## Support

For installation help and troubleshooting, see:
- INSTALLATION.md - Detailed installation guide
- README.md - Quick start and overview
- CLI_USAGE.md - CLI tool documentation

## License

See package contents for license information.
