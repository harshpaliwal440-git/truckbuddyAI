import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const standaloneDir = path.join(rootDir, '.next', 'standalone');
const standaloneServer = path.join(standaloneDir, 'server.js');
const staticSrc = path.join(rootDir, '.next', 'static');
const staticDest = path.join(standaloneDir, '.next', 'static');
const publicSrc = path.join(rootDir, 'public');
const publicDest = path.join(standaloneDir, 'public');

function copyDirIfPresent(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true, force: true });
}

function prepareStandaloneAssets(forceCopy = false) {
  if (!fs.existsSync(standaloneServer)) return;
  if (forceCopy || !fs.existsSync(staticDest)) {
    copyDirIfPresent(staticSrc, staticDest);
  }
  if (forceCopy || !fs.existsSync(publicDest)) {
    copyDirIfPresent(publicSrc, publicDest);
  }
}

if (process.argv.includes('--prepare-only')) {
  prepareStandaloneAssets(true);
  process.exit(0);
}

const parsedPort = Number.parseInt(process.env.PORT ?? '', 10);
const port = Number.isInteger(parsedPort) && parsedPort > 0 ? String(parsedPort) : '3000';
const host = '0.0.0.0';

// Enforce Cloud Run compatible production binding (overrides container HOSTNAME like pod IDs)
const childEnv = {
  ...process.env,
  NODE_ENV: 'production',
  PORT: port,
  HOSTNAME: host,
};

let child;
if (fs.existsSync(standaloneServer)) {
  prepareStandaloneAssets();
  console.log(`[TruckBuddy] Starting standalone production server on http://${host}:${port}`);
  child = spawn(process.execPath, [standaloneServer], {
    cwd: standaloneDir,
    env: childEnv,
    stdio: 'inherit',
  });
} else {
  const nextBin = path.join(rootDir, 'node_modules', 'next', 'dist', 'bin', 'next');
  console.log(`[TruckBuddy] Starting Next.js production server on http://${host}:${port}`);
  child = spawn(process.execPath, [nextBin, 'start', '-p', port, '-H', host], {
    cwd: rootDir,
    env: childEnv,
    stdio: 'inherit',
  });
}

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    if (child && !child.killed) {
      child.kill(signal);
    }
  });
}

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});

child.on('error', (err) => {
  console.error('[TruckBuddy] Failed to start production server:', err);
  process.exit(1);
});
