import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(scriptDirectory, '..');
const configuredPersistence = process.env.KWANELE_LOCAL_PERSIST_TO?.trim();
const persistenceDirectory = configuredPersistence || (
  process.platform === 'win32'
    ? path.join(os.tmpdir(), 'kwanele-portfolio-api-local')
    : path.join(projectDirectory, '.wrangler', 'local')
);

const args = process.argv.slice(2);
if (args[0] === 'dev' && !args.includes('--port')) {
  args.push('--port', '8787');
}
if (!args.includes('--persist-to')) {
  args.push('--persist-to', persistenceDirectory);
}

await mkdir(persistenceDirectory, { recursive: true });

const wranglerPath = path.join(projectDirectory, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const child = spawn(process.execPath, [wranglerPath, ...args], {
  cwd: projectDirectory,
  env: process.env,
  stdio: 'inherit',
});

child.on('error', (error) => {
  console.error(`Unable to start Wrangler: ${error.message}`);
  process.exitCode = 1;
});

child.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal === null ? 1 : 1);
});
