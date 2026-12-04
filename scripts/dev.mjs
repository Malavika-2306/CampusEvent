import { spawn } from 'node:child_process';

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const processes = [
  spawn(npmCmd, ['--prefix', 'Backend', 'run', 'dev'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  }),
  spawn(npmCmd, ['--prefix', 'Frontend', 'run', 'dev'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  }),
];

function shutdown() {
  for (const child of processes) {
    if (!child.killed) {
      child.kill();
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

for (const child of processes) {
  child.on('exit', (code) => {
    if (code && code !== 0) {
      shutdown();
    }
  });
}
