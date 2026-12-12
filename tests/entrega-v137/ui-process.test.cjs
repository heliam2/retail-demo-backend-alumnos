const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { descendants, verifyStopped, observeChild, readinessProof, verifyBrowserProof, waitForChild, superviseChild } = require('./ui-process.cjs');
test('ownership includes descendants even after parent exited, never unrelated processes', () => {
  const rows = [{ pid: 2, parent: 1, stamp: 'a' }, { pid: 3, parent: 2, stamp: 'b' }, { pid: 9, parent: 8, stamp: 'c' }];
  assert.deepEqual(descendants(1, rows).map(row => row.pid), [2,3]);
  assert.throws(() => verifyStopped(rows.slice(0,2), rows), /surviv/);
  assert.equal(verifyStopped(rows.slice(0,2), [{ pid: 2, parent: 8, stamp: 'REUSED' }]), true);
});
test('child spawn errors and interruptions are bounded and cannot become readiness', async () => {
  const child = new EventEmitter(); child.exitCode = null; child.signalCode = null;
  const watched = observeChild(child);
  child.emit('error', new Error('ENOENT'));
  await assert.rejects(watched.ready(async () => true), /start/);
  const live = new EventEmitter(); live.exitCode = null; live.signalCode = null;
  const abort = new AbortController(); const observed = observeChild(live, { signal: abort.signal, timeout: 20 });
  abort.abort(); await assert.rejects(observed.ready(async () => false), /interrupt/);
  const deadline = observeChild(live, { timeout: 10 });
  await assert.rejects(deadline.ready(async () => false), /timed out/);
});
test('readiness requires instance proof, not arbitrary HTTP 200', () => {
  assert.equal(readinessProof({ isolated: true, instance: 'owned' }, 'owned'), true);
  assert.equal(readinessProof({ isolated: true, instance: 'other' }, 'owned'), false);
  assert.equal(readinessProof({}, 'owned'), false);
});
test('CDP proof must match the exact owned browser PID and fresh profile', () => {
  const proof = { arguments: ['--user-data-dir=C:/owned/profile'], processInfo: [{ type: 'browser', id: 12 }] };
  assert.equal(verifyBrowserProof(proof, 'C:/owned/profile', 12), true);
  assert.throws(() => verifyBrowserProof(proof, 'C:/personal/profile', 12), /ownership/);
  assert.throws(() => verifyBrowserProof(proof, 'C:/owned/profile', 13), /ownership/);
});
test('launcher interruption and deadline await verified tree stop; failed stop is explicit', async () => {
  const child = new EventEmitter(); child.exitCode = null; child.signalCode = null;
  const abort = new AbortController(); let stops = 0;
  const result = waitForChild(child, { signal: abort.signal, timeout: 100,
    terminate: async () => { stops++; child.exitCode = 1; child.emit('close', 1, null); } });
  abort.abort();
  assert.deepEqual(await result, { code: 1, signal: null, interrupted: true, cleanupVerified: true });
  assert.equal(stops, 1);
  const failed = new EventEmitter(); failed.exitCode = null; failed.signalCode = null;
  const blocked = await waitForChild(failed, { timeout: 5, terminate: async () => { throw new Error('child survives'); } });
  assert.equal(blocked.cleanupVerified, false); assert.equal(blocked.interrupted, true);
});
test('previously observed leaf remains owned after its intermediate launcher disappears', () => {
  const child = new EventEmitter(); child.pid = 100;
  let rows = [{ pid: 100, parent: 1, stamp: 'root' }, { pid: 101, parent: 100, stamp: 'helper' }, { pid: 102, parent: 101, stamp: 'leaf' }];
  const watched = observeChild(child, { tableReader: () => rows });
  watched.capture();
  rows = [{ pid: 102, parent: 101, stamp: 'leaf' }];
  assert.ok(watched.capture().some(row => row.pid === 102));
  assert.throws(() => verifyStopped(watched.capture(), rows), /surviv/);
});
test('capture failure after spawn always attempts verified shutdown and retains uncertainty', async () => {
  const child = new EventEmitter(); child.pid = 10; child.exitCode = null; child.signalCode = null;
  let stops = 0;
  const options = { observe: () => ({ capture() { throw new Error('CIM failed'); } }),
    terminate: async () => { stops++; throw new Error('Cannot verify stop'); } };
  const result = await superviseChild(child, options);
  assert.equal(stops, 1); assert.equal(result.cleanupVerified, false);
  assert.match(result.blocked, /observation/);
});
