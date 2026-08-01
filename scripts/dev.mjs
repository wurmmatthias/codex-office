import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const ngCli = join(root, 'node_modules', '@angular', 'cli', 'bin', 'ng.js');
const children = [];

const server = spawn(process.execPath, ['--watch', 'server/index.mjs'], {
  cwd: root,
  stdio: 'inherit',
});
children.push(server);

const angular = spawn(process.execPath, [ngCli, 'serve', '--proxy-config', 'proxy.conf.json'], {
  cwd: root,
  stdio: 'inherit',
});
children.push(angular);

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (!child.killed) child.kill();
  setTimeout(() => process.exit(code), 150);
}

for (const child of children) {
  child.on('exit', (code) => {
    if (!stopping && code) stop(code);
  });
}

process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
