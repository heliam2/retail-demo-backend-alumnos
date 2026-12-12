const { spawnSync } = require('node:child_process');
const watched = new WeakMap();

function descendants(root, rows) {
  const known = new Set([root]); let changed = true;
  while (changed) { changed = false; for (const row of rows) if (known.has(row.parent) && !known.has(row.pid)) { known.add(row.pid); changed = true; } }
  return rows.filter(row => known.has(row.pid));
}
function processTable() {
  if (process.platform === 'win32') {
    const command = 'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CreationDate | ConvertTo-Json -Compress';
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8', windowsHide: true, timeout: 10000 });
    if (result.status !== 0) throw new Error('Cannot verify owned process identities');
    const rows = JSON.parse(result.stdout);
    return (Array.isArray(rows) ? rows : [rows]).map(row => ({ pid: row.ProcessId, parent: row.ParentProcessId, stamp: row.CreationDate }));
  }
  const result = spawnSync('ps', ['-eo', 'pid=,ppid=,lstart='], { encoding: 'utf8', timeout: 10000 });
  if (result.status !== 0) throw new Error('Cannot verify owned process identities');
  return result.stdout.trim().split(/\r?\n/).map(line => { const match = /^\s*(\d+)\s+(\d+)\s+(.+)$/.exec(line);
    if (!match) throw new Error('Invalid process identity table'); return { pid: +match[1], parent: +match[2], stamp: match[3] }; });
}
function verifyStopped(owned, current) {
  if (owned.some(row => current.some(now => now.pid === row.pid && now.stamp === row.stamp))) throw new Error('An owned process or descendant survives cleanup');
  return true;
}
function observeChild(child, { signal, timeout = 20000, tableReader = processTable } = {}) {
  let failure;
  child.on('error', () => { failure = new Error('Owned child could not start'); });
  const ledger = new Map();
  const record = { child, identity: null,
    capture() {
      if (!child.pid) return [];
      const table = tableReader();
      const root = table.find(row => row.pid === child.pid);
      if (record.identity && root && root.stamp !== record.identity.stamp) throw new Error('Owned process identity changed');
      if (!record.identity && root) record.identity = root;
      const seeds = new Set([child.pid, ...[...ledger.values()].filter(old =>
        !table.some(now => now.pid === old.pid && now.stamp !== old.stamp)).map(old => old.pid)]);
      for (const seed of seeds) for (const row of descendants(seed, table)) {
        const previous = ledger.get(row.pid);
        if (!previous || previous.stamp === row.stamp) ledger.set(row.pid, row);
      }
      return [...ledger.values()];
    },
    async ready(check) {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        if (failure) throw failure;
        if (signal?.aborted) throw new Error('Owned UI startup interrupted');
        if (child.exitCode !== null || child.signalCode !== null) throw new Error('Owned child exited before readiness');
        if (await check()) return;
        await new Promise(resolve => setTimeout(resolve, Math.min(50, Math.max(1, end - Date.now()))));
      }
      throw new Error('Owned UI readiness timed out');
    },
  };
  watched.set(child, record); return record;
}
async function stopOwned(child) {
  if (!child?.pid) return;
  const record = watched.get(child);
  if (!record) throw new Error('Refusing to stop an unregistered process');
  const owned = record.capture();
  if (!owned.length) return;
  const active = processTable().filter(now => owned.some(old => old.pid === now.pid && old.stamp === now.stamp));
  if (!active.length) return;
  if (process.platform === 'win32') {
    // Every termination is bound to a registered PID, never a process name.
    if (active.some(row => row.pid === child.pid)) spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 10000 });
    // The launcher can have exited first. Only still-matching, previously owned descendants may be stopped.
    const remaining = processTable();
    for (const row of [...owned].reverse()) if (remaining.some(now => now.pid === row.pid && now.stamp === row.stamp)) {
      spawnSync('taskkill.exe', ['/PID', String(row.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 10000 });
    }
  } else {
    for (const row of [...owned].reverse()) { try { process.kill(row.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; } }
  }
  const end = Date.now() + 5000;
  do {
    const current = processTable();
    try { verifyStopped(owned, current); return; } catch { /* bounded child tree shutdown */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  } while (Date.now() < end);
  throw new Error('An owned process or descendant survives cleanup');
}
const readinessProof = (body, instance) => body?.isolated === true && body.instance === instance;
function verifyBrowserProof(proof, profile, pid) {
  if (!proof.arguments?.includes('--user-data-dir=' + profile) ||
    !proof.processInfo?.some(row => row.type === 'browser' && row.id === pid)) throw new Error('CDP ownership proof failed');
  return true;
}
function waitForChild(child, { signal, timeout = 900000, terminate = stopOwned } = {}) {
  return new Promise(resolve => {
    let finished = false, interrupted = false, stopping;
    const complete = async (code, signalValue) => {
      if (finished) return; finished = true; clearTimeout(timer);
      signal?.removeEventListener('abort', interrupt);
      child.removeListener('close', complete); child.removeListener('error', failed);
      let cleanupVerified = true;
      try { await (stopping || terminate(child)); } catch { cleanupVerified = false; }
      resolve({ code, signal: signalValue || null, interrupted, cleanupVerified });
    };
    const interrupt = () => {
      interrupted = true;
      // Start on a microtask so a synchronous close event sees the same stop promise.
      stopping ||= Promise.resolve().then(() => terminate(child));
      stopping.then(() => complete(child.exitCode, child.signalCode), () => complete(child.exitCode, child.signalCode));
    };
    const failed = () => complete(null, null);
    const timer = setTimeout(interrupt, timeout);
    child.once('close', complete); child.once('error', failed);
    signal?.addEventListener('abort', interrupt, { once: true });
    if (signal?.aborted) interrupt();
    else if (child.exitCode !== null || child.signalCode !== null) complete(child.exitCode, child.signalCode);
  });
}
async function superviseChild(child, { signal, observe = observeChild, wait = waitForChild, terminate = stopOwned, setup = () => {} } = {}) {
  try {
    const observation = observe(child);
    setup();
    observation.capture();
    return await wait(child, { signal, terminate });
  } catch {
    let cleanupVerified = false;
    try { await terminate(child); cleanupVerified = true; } catch { /* retain resources on uncertain shutdown */ }
    return { code: child.exitCode, signal: child.signalCode || null, interrupted: Boolean(signal?.aborted), cleanupVerified,
      blocked: 'Owned launcher observation failed' };
  }
}
module.exports = { descendants, processTable, verifyStopped, observeChild, stopOwned, readinessProof, verifyBrowserProof, waitForChild, superviseChild };
