#!/usr/bin/env python3
"""
Share-O-Tron Git GUI Bridge
Simple HTTP server that bridges the HTML GUI with the sot-git CLI tool
"""

import json
import subprocess
import sys
import os
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
import threading
import webbrowser
import time

class GitBridgeHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # Suppress default logging
        pass
    
    def do_GET(self):
        """Serve the GUI HTML file"""
        if self.path == '/' or self.path == '/gui':
            try:
                # Serve the main GUI file
                gui_file = os.path.join(os.path.dirname(__file__), 'sot-git-gui.html')
                with open(gui_file, 'r', encoding='utf-8') as f:
                    content = f.read()
                
                self.send_response(200)
                self.send_header('Content-type', 'text/html')
                self.send_header('Cache-Control', 'no-cache')
                self.end_headers()
                self.wfile.write(content.encode('utf-8'))
            except FileNotFoundError:
                self.send_error(404, "GUI file not found")
        else:
            self.send_error(404, "Not found")
    
    def do_POST(self):
        """Handle CLI command requests"""
        if self.path == '/api/cli':
            try:
                # Read request data
                content_length = int(self.headers['Content-Length'])
                post_data = self.rfile.read(content_length)
                request = json.loads(post_data.decode('utf-8'))
                
                command = request.get('command', '')
                args = request.get('args', [])
                
                # Execute sot-git command
                result = self.execute_sot_git(command, args)
                
                # Send response
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                
                response = json.dumps(result)
                self.wfile.write(response.encode('utf-8'))
                
            except Exception as e:
                self.send_error(500, f"Server error: {str(e)}")
        else:
            self.send_error(404, "API endpoint not found")
    
    def do_OPTIONS(self):
        """Handle CORS preflight requests"""
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()
    
    def execute_sot_git(self, command, args):
        """Execute sot-git CLI command and return result"""
        try:
            # Find sot-git executable
            sot_git_path = self.find_sot_git()
            if not sot_git_path:
                return {
                    'success': False,
                    'error': 'sot-git command not found. Please ensure it is installed and in your PATH.',
                    'output': ''
                }
            
            # Build command
            cmd = [sot_git_path, command] + args
            
            # Execute command
            process = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=30
            )
            
            if process.returncode == 0:
                return {
                    'success': True,
                    'output': process.stdout.strip(),
                    'error': ''
                }
            else:
                return {
                    'success': False,
                    'output': process.stdout.strip(),
                    'error': process.stderr.strip() or f"Command failed with exit code {process.returncode}"
                }
                
        except subprocess.TimeoutExpired:
            return {
                'success': False,
                'error': 'Command timed out after 30 seconds',
                'output': ''
            }
        except Exception as e:
            return {
                'success': False,
                'error': f"Execution error: {str(e)}",
                'output': ''
            }
    
    def find_sot_git(self):
        """Find the sot-git executable"""
        # Check if sot-git is in PATH
        try:
            result = subprocess.run(['which', 'sot-git'], capture_output=True, text=True)
            if result.returncode == 0:
                return 'sot-git'
        except:
            pass
        
        # Check common installation locations
        possible_paths = [
            '/usr/local/bin/sot-git',
            '/usr/bin/sot-git',
            os.path.expanduser('~/.local/bin/sot-git'),
            os.path.join(os.path.dirname(__file__), 'sot-git'),
        ]
        
        for path in possible_paths:
            if os.path.exists(path) and os.access(path, os.X_OK):
                return path
        
        return None

def start_server(port=8080, open_browser=True):
    """Start the HTTP server"""
    server_address = ('127.0.0.1', port)
    httpd = HTTPServer(server_address, GitBridgeHandler)
    
    print(f"🚀 Share-O-Tron Git GUI starting...")
    print(f"📱 GUI available at: http://127.0.0.1:{port}")
    print(f"🔧 Bridge server running on port {port}")
    
    if open_browser:
        print(f"⚠️  Press Ctrl+C to stop the server")
        # Open browser after a short delay
        def open_browser_delayed():
            time.sleep(1)
            webbrowser.open(f'http://127.0.0.1:{port}')
        
        browser_thread = threading.Thread(target=open_browser_delayed)
        browser_thread.daemon = True
        browser_thread.start()
    
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n👋 Shutting down GUI server...")
        httpd.shutdown()

if __name__ == '__main__':
    # Parse command line arguments
    port = 8080
    open_browser = True
    
    for i, arg in enumerate(sys.argv[1:], 1):
        if arg.isdigit():
            port = int(arg)
        elif arg == '--no-browser':
            open_browser = False
        elif arg in ['--help', '-h']:
            print("Share-O-Tron Git GUI Bridge")
            print("Usage: python3 sot-git-bridge.py [port] [--no-browser]")
            print("  port: Port number (default: 8080)")
            print("  --no-browser: Don't open browser automatically")
            sys.exit(0)
    
    start_server(port, open_browser)