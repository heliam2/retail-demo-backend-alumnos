const { fork } = require('node:child_process');
const { observeChild, stopOwned, processTable } = require('./ui-process.cjs');
if (process.argv[2] === '--leaf') {
  setInterval(() => {}, 1000); process.send({ ready: true });
} else if (process.argv[2] === '--owner') {
  const leaf = fork(__filename, ['--leaf'], { windowsHide: true, stdio: ['ignore','ignore','ignore','ipc'] });
  leaf.on('error', () => process.exit(2));
  leaf.once('message', () => process.send({ leaf: leaf.pid }));
  setInterval(() => {}, 1000);
} else {
  const test = require('node:test');
  const assert = require('node:assert/strict');
  test('real owned Node parent and descendant both stop before cleanup can succeed', { timeout: 30000 }, async () => {
    const child = fork(__filename, ['--owner'], { windowsHide: true, stdio: ['ignore','ignore','ignore','ipc'] });
    const observed = observeChild(child); let leaf;
    child.on('message', message => { leaf = message.leaf; });
    try {
      observed.capture(); await observed.ready(async () => Number.isInteger(leaf));
      assert.ok(processTable().some(row => row.pid === leaf));
      await stopOwned(child);
      assert.equal(processTable().some(row => row.pid === child.pid || row.pid === leaf), false);
    } finally { await stopOwned(child); }
  });
}
