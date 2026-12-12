const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const { spawn, fork } = require('node:child_process');
const { observeChild, stopOwned, readinessProof, verifyBrowserProof } = require('./ui-process.cjs');
const { randomUUID } = require('node:crypto');

function assertOrigin(value) {
  if (!/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(value || '') || +new URL(value).port > 65535) throw new Error('UI origin must be canonical owned loopback');
  return value;
}
function resolveChrome(explicit = process.env.QA_CHROME_EXECUTABLE) {
  const candidates = explicit ? [explicit] : process.platform === 'win32' ? [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  ] : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  const executable = candidates.find(file => path.isAbsolute(file) && fs.statSync(file, { throwIfNoEntry: false })?.isFile());
  if (!executable) throw new Error('An installed Chrome browser is required; no installation attempted');
  return fs.realpathSync(executable);
}
function createProfile(root) { return fs.mkdtempSync(path.join(fs.realpathSync(root), 'chrome-profile-')); }
function removeOwnedTree(directory, owner) {
  const actual = fs.realpathSync(directory), parent = fs.realpathSync(owner);
  if (path.dirname(actual) !== parent || !/^(chrome-profile-|ui-)/.test(path.basename(actual))) throw new Error('Unsafe UI cleanup path');
  fs.rmSync(actual, { recursive: true });
}
class ResourceOwner {
  constructor(signal) { this.resources = []; this.cleanups = []; this.report = null; this.signal = signal; }
  add(close) { this.resources.push(close); }
  addCleanup(close) { this.cleanups.push(close); }
  async close() {
    if (this.report) return this.report;
    const errors = [];
    while (this.resources.length) { try { await this.resources.pop()(); } catch { errors.push('Owned UI resource cleanup failed'); } }
    if (!errors.length) while (this.cleanups.length) { try { await this.cleanups.pop()(); } catch { errors.push('Owned UI resource cleanup failed'); } }
    return this.report = { closed: !errors.length, errors };
  }
}
async function listen(server) {
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}
function closeServer(server) {
  return new Promise((resolve, reject) => { server.close(error => error ? reject(error) : resolve()); server.closeAllConnections?.(); });
}
function resourceCategory(pathname) {
  if (/\/tests\/karate-ui\/(index|smoke)\.html$/.test(pathname)) return 'html';
  if (pathname.endsWith('/bootstrap.js')) return 'bootstrap';
  if (/\/(mount|smoke)\.jsx$/.test(pathname)) return 'entry';
  if (pathname === '/@react-refresh') return 'react-refresh';
  if (/react(?:-dom)?(?:_|\.|\/)/.test(pathname)) return 'react';
  if (pathname.includes('/deps/') || pathname.includes('/node_modules/')) return 'dependency';
  if (/\.css$/.test(pathname)) return 'css';
  if (pathname.startsWith('/api/') || pathname === '/__qa_ui/config') return 'api';
  return 'other';
}
async function createProxy(origins, secret, observeResource = () => {}) {
  const allowed = new Set(origins.map(assertOrigin));
  const sockets = new Set();
  const observedSockets = new WeakSet();
  function track(socket) {
    if (observedSockets.has(socket)) return;
    observedSockets.add(socket); sockets.add(socket);
    socket.on('error', () => socket.destroy()); socket.on('close', () => sockets.delete(socket));
  }
  const server = http.createServer((req, res) => {
    req.on('error', () => req.destroy()); res.on('error', () => res.destroy());
    let target;
    try { target = new URL(req.url); } catch { res.writeHead(403).end(); return; }
    if (target.username || target.password || !allowed.has(target.origin)) { observeResource('external', 403); res.writeHead(403).end(); return; }
    const upstream = http.request(target, { method: req.method, headers: { ...req.headers, host: target.host,
      ...(secret ? { 'x-qa-fixture': secret } : {}) } }, reply => {
      observeResource(resourceCategory(target.pathname), reply.statusCode);
      reply.on('error', () => { reply.destroy(); res.destroy(); });
      res.writeHead(reply.statusCode, reply.headers); reply.pipe(res);
    });
    upstream.on('socket', track);
    upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    req.pipe(upstream);
  });
  server.on('connect', (req, socket) => socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'));
  server.on('upgrade', (req, socket) => socket.destroy());
  server.on('connection', track);
  const url = await listen(server);
  return { url, async close() { for (const socket of sockets) socket.destroy(); await closeServer(server); } };
}
function browserArgs({ profile, port, proxy }) {
  assertOrigin(proxy);
  if (!profile || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid owned browser configuration');
  return ['--headless=new', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=' + port,
    '--remote-allow-origins=http://127.0.0.1:' + port, '--user-data-dir=' + profile,
    '--proxy-server=' + proxy, '--proxy-bypass-list=<-loopback>',
    '--enable-automation', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-default-apps',
    '--disable-extensions', '--disable-quic', '--no-first-run', '--no-default-browser-check',
    '--disable-features=MediaRouter,OptimizationHints', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', 'about:blank'];
}
async function freePort() { const server = http.createServer(); await listen(server); const port = server.address().port; await closeServer(server); return port; }
async function browserProof(url, profile, pid, signal) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'ws:' || parsed.hostname !== '127.0.0.1') throw new Error('Invalid owned CDP endpoint');
  const socket = new WebSocket(url);
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP handshake timed out')), 3000);
      socket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('CDP handshake failed')); }, { once: true });
    });
    const command = (id, method) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error('CDP proof timed out')), 3000);
      function finish(error, value) { clearTimeout(timer); socket.removeEventListener('message', message); error ? reject(error) : resolve(value); }
      function message(event) { try { const data = JSON.parse(event.data); if (data.id === id) finish(data.error ? new Error('CDP proof failed') : null, data.result); } catch { finish(new Error('CDP proof was malformed')); } }
      socket.addEventListener('message', message);
      if (signal?.aborted) return finish(new Error('CDP proof interrupted'));
      socket.send(JSON.stringify({ id, method }));
    });
    const args = await command(1, 'Browser.getBrowserCommandLine');
    const info = await command(2, 'SystemInfo.getProcessInfo');
    verifyBrowserProof({ arguments: args.arguments, processInfo: info.processInfo }, profile, pid);
  } finally { socket.close(); }
}
async function startBrowser(owner, root, origins, secret, observeResource) {
  const executable = resolveChrome();
  const profile = createProfile(root); owner.addCleanup(async () => removeOwnedTree(profile, root));
  const proxy = await createProxy(origins, secret, observeResource); owner.add(() => proxy.close());
  const port = await freePort();
  const child = spawn(executable, browserArgs({ profile, port, proxy: proxy.url }), { windowsHide: true, stdio: 'ignore' });
  const observed = observeChild(child, { signal: owner.signal });
  owner.add(() => stopOwned(child));
  observed.capture();
  let version;
  await observed.ready(async () => { try {
    const response = await fetch('http://127.0.0.1:' + port + '/json/version', { signal: AbortSignal.timeout(1000), redirect: 'error' });
    const info = response.ok ? await response.json() : null;
    if (!info || !/^Chrome\//.test(info.Browser) || new URL(info.webSocketDebuggerUrl).port !== String(port)) return false;
    version = info; return true;
  } catch { return false; } });
  await browserProof(version.webSocketDebuggerUrl, profile, child.pid, owner.signal);
  return { type: 'chrome', start: false, host: '127.0.0.1', port, headless: true,
    screenshotOnFailure: false, showBrowserLog: false, showDriverLog: false, showProcessLog: false };
}
async function startFrontend(owner, directory, apiURL, secret) {
  const port = await freePort();
  const instance = randomUUID();
  const child = fork(path.join(__dirname, 'ui-vite.cjs'), [directory, apiURL, String(port)], {
    cwd: directory, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    env: { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(path|systemroot|windir|comspec|temp|tmp|localappdata|appdata|userprofile|home)$/i.test(key))),
      QA_UI_INSTANCE: instance, QA_UI_SECRET: secret },
  });
  const observed = observeChild(child, { signal: owner.signal });
  owner.add(() => stopOwned(child));
  observed.capture();
  const origin = 'http://127.0.0.1:' + port;
  await observed.ready(async () => { try {
    const response = await fetch(origin + '/__qa_v137/context', { headers: { 'x-qa-fixture': secret }, redirect: 'error', signal: AbortSignal.timeout(1000) });
    return response.ok && readinessProof(await response.json(), instance);
  } catch { return false; } });
  return origin;
}
module.exports = { assertOrigin, resolveChrome, createProxy, createProfile, removeOwnedTree, browserArgs, ResourceOwner,
  listen, closeServer, startBrowser, startFrontend, stopOwned };
