const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const { once } = require('node:events');
const { assertOrigin, resolveChrome, createProxy, createProfile, removeOwnedTree, browserArgs, ResourceOwner } = require('./ui-runtime.cjs');

test('browser origin validation rejects remote, aliases, paths and credentials', () => {
  assert.equal(assertOrigin('http://127.0.0.1:1234'), 'http://127.0.0.1:1234');
  for (const value of ['http://localhost:1', 'http://127.0.0.1:1/x', 'http://127.1:1', 'https://example.test', 'http://x@127.0.0.1:1']) assert.throws(() => assertOrigin(value));
  assert.throws(() => resolveChrome(path.join(os.tmpdir(), 'missing-chrome-executable.exe')), /browser|Chrome/);
});
test('discardable browser profile is exclusive and deletion cannot escape its owner', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-ui-test-'));
  try {
    const profile = createProfile(root);
    assert.ok(fs.statSync(profile).isDirectory());
    assert.notEqual(profile, createProfile(root));
    assert.throws(() => removeOwnedTree(path.dirname(root), root), /Unsafe/);
    removeOwnedTree(profile, root);
    assert.equal(fs.existsSync(profile), false);
  } finally { fs.rmSync(root, { recursive: true }); }
});
test('browser flags use an owned profile, headless CDP and mandatory proxy without personal session reuse', () => {
  const args = browserArgs({ profile: 'C:/owned/profile', port: 3210, proxy: 'http://127.0.0.1:3211' });
  assert.ok(args.includes('--headless=new'));
  assert.ok(args.includes('--remote-debugging-address=127.0.0.1'));
  assert.ok(args.includes('--proxy-bypass-list=<-loopback>'));
  assert.ok(args.includes('--user-data-dir=C:/owned/profile'));
  assert.throws(() => browserArgs({ profile: '', port: 3210, proxy: 'http://127.0.0.1:3211' }));
});
test('deny-default proxy only forwards exact owned HTTP origin; IP, TLS and outside targets are rejected', async () => {
  let hits = 0;
  const server = http.createServer((req, res) => { hits++; res.end('owned'); });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const proxy = await createProxy([origin]);
  const request = target => new Promise((resolve, reject) => {
    http.get(proxy.url, { path: target }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); }).on('error', reject);
  });
  try {
    assert.equal(await request(origin + '/fixture'), 200);
    assert.equal(await request('http://192.0.2.1:80/private'), 403);
    assert.equal(await request('http://127.0.0.1:1/private'), 403);
    assert.equal(await request('https://example.test/'), 403);
    assert.equal(hits, 1);
  } finally { await proxy.close(); await new Promise(resolve => server.close(resolve)); }
});
test('resource cleanup is reverse ordered and continues after partial start or cleanup failure', async () => {
  const owner = new ResourceOwner(); const seen = [];
  owner.add(async () => seen.push('first'));
  owner.add(async () => { seen.push('failure'); throw new Error('sensitive diagnostic'); });
  owner.add(async () => seen.push('last'));
  const report = await owner.close();
  assert.deepEqual(seen, ['last', 'failure', 'first']);
  assert.deepEqual(report, { closed: false, errors: ['Owned UI resource cleanup failed'] });
  assert.deepEqual(await owner.close(), report);
});
test('resource failure retains profiles and temporary trees rather than deleting active resources', async () => {
  const owner = new ResourceOwner(); let removed = false;
  owner.addCleanup(async () => { removed = true; });
  owner.add(async () => { throw new Error('surviving descendant'); });
  assert.equal((await owner.close()).closed, false);
  assert.equal(removed, false);
});
test('CONNECT and upgrade resets cannot crash the proxy or leak upgraded sockets', async () => {
  const proxy = await createProxy(['http://127.0.0.1:1234']);
  const port = Number(new URL(proxy.url).port);
  try {
    for (const request of ['CONNECT example.test:443 HTTP/1.1\r\nHost: example.test\r\n\r\n',
      'GET http://example.test/ HTTP/1.1\r\nHost: example.test\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n']) {
      await new Promise(resolve => {
        const socket = net.connect(port, '127.0.0.1', () => { socket.write(request); socket.resetAndDestroy(); resolve(); });
        socket.on('error', () => resolve());
      });
    }
    await new Promise(resolve => setTimeout(resolve, 30));
  } finally { await proxy.close(); }
});
test('reused upstream connections do not accumulate socket listeners', async () => {
  const warnings = []; const warning = event => { if (event.name === 'MaxListenersExceededWarning') warnings.push(event.name); };
  process.on('warning', warning);
  const server = http.createServer((req, res) => res.end('owned'));
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const proxy = await createProxy([origin]);
  try {
    for (let index = 0; index < 25; index++) await new Promise((resolve, reject) => {
      http.get(proxy.url, { path: origin + '/asset' }, response => { response.resume(); response.once('end', resolve); }).once('error', reject);
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(warnings, []);
  } finally { process.removeListener('warning', warning); await proxy.close(); await closeServerForTest(server); }
});
test('resource evidence contains only category and HTTP status, never URL/query/body', async () => {
  const events = [];
  const server = http.createServer((req, res) => res.end('PRIVATE_BODY'));
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const proxy = await createProxy([origin], 'PRIVATE_SECRET', (category, status) => events.push({ category, status }));
  try {
    await new Promise((resolve, reject) => http.get(proxy.url, { path: origin + '/tests/karate-ui/bootstrap.js?PRIVATE_QUERY' }, response => {
      response.resume(); response.on('end', resolve);
    }).on('error', reject));
    assert.deepEqual(events, [{ category: 'bootstrap', status: 200 }]);
    assert.doesNotMatch(JSON.stringify(events), /PRIVATE|127\.0\.0\.1/);
  } finally { await proxy.close(); await closeServerForTest(server); }
});
function closeServerForTest(server) { return new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }); }
