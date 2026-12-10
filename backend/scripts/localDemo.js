const { spawn } = require('node:child_process');
const path = require('node:path');
const { useLocalFirebase } = require('../lib/localFirebase');

const repository = path.resolve(__dirname, '../..');
const env = { ...process.env, NODE_ENV: 'development', ORIN_LOCAL_EMULATORS: 'true', PORT: '5000' };
if (!useLocalFirebase(env)) {
  throw new Error('Launch the demo using the Firebase emulators:exec command in the README.');
}
const processes = new Set();

function run(args, directory, overrides = {}) {
  const child = spawn(process.execPath, args, { cwd: path.join(repository, directory),
    env: { ...env, ...overrides }, stdio: 'inherit' });
  processes.add(child);
  child.once('exit', () => processes.delete(child));
  return child;
}

function stop(signal = 'SIGTERM') {
  for (const child of processes) child.kill(signal);
}

for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop(signal));

const seed = run(['scripts/seedLocal.js'], 'backend');
seed.once('error', error => { console.error(error.message); process.exitCode = 1; });
seed.once('exit', code => {
  if (code !== 0) { process.exitCode = code ?? 1; return; }
  const services = [
    run(['server.js'], 'backend'),
    run(['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], 'frontend',
      { VITE_ORIN_USE_EMULATORS: 'true' }),
  ];
  for (const service of services) {
    service.once('error', error => { console.error(error.message); process.exitCode = 1; stop(); });
    service.once('exit', code => { if (code) process.exitCode = code; stop(); });
  }
});
