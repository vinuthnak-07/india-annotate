const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

console.log('\x1b[36m%s\x1b[0m', '==================================================');
console.log('\x1b[36m%s\x1b[0m', '   IndiaAnnotate Platform Runner is starting...   ');
console.log('\x1b[36m%s\x1b[0m', '==================================================');

// Determine paths
const backendDir = path.join(__dirname, 'backend');
const frontendDir = path.join(__dirname, 'frontend');

// Find Python executable inside virtual env
let pythonExec = 'python';
const winVenvPython = path.join(backendDir, 'venv', 'Scripts', 'python.exe');
const unixVenvPython = path.join(backendDir, 'venv', 'bin', 'python');

if (fs.existsSync(winVenvPython)) {
  pythonExec = winVenvPython;
} else if (fs.existsSync(unixVenvPython)) {
  pythonExec = unixVenvPython;
} else {
  console.log('\x1b[33m%s\x1b[0m', 'Warning: Python virtual environment not found. Using system python.');
}

console.log(`Backend path: ${backendDir}`);
console.log(`Frontend path: ${frontendDir}`);
console.log(`Python executable: ${pythonExec}\n`);

// Start backend
console.log('\x1b[34m%s\x1b[0m', '[System] Starting Backend (Flask)...');
const backendProcess = spawn(pythonExec, ['app.py'], {
  cwd: backendDir,
  shell: true,
  env: { ...process.env, PYTHONUNBUFFERED: '1' }
});

// Start frontend
console.log('\x1b[35m%s\x1b[0m', '[System] Starting Frontend (React)...');
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const frontendProcess = spawn(npmCmd, ['start'], {
  cwd: frontendDir,
  shell: true
});

function logWithPrefix(prefix, colorCode, data) {
  const lines = data.toString().trim().split('\n');
  lines.forEach(line => {
    if (line.trim()) {
      console.log(`\x1b[${colorCode}m${prefix}\x1b[0m ${line}`);
    }
  });
}

// Log backend output (Cyan: 36)
backendProcess.stdout.on('data', (data) => {
  logWithPrefix('[Backend]', '36', data);
});
backendProcess.stderr.on('data', (data) => {
  logWithPrefix('[Backend/Err]', '31', data);
});

// Log frontend output (Magenta: 35)
frontendProcess.stdout.on('data', (data) => {
  logWithPrefix('[Frontend]', '35', data);
});
frontendProcess.stderr.on('data', (data) => {
  logWithPrefix('[Frontend/Err]', '33', data);
});

// Graceful shutdown
function shutdown() {
  console.log('\n\x1b[31m%s\x1b[0m', '[System] Shutting down all processes...');
  backendProcess.kill();
  frontendProcess.kill();
  process.exit();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('exit', () => {
  backendProcess.kill();
  frontendProcess.kill();
});
