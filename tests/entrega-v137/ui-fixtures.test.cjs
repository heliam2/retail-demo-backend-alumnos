const test = require('node:test');
const assert = require('node:assert/strict');
const { createTransport } = require('./ui-fixtures.cjs');
test('controlled transport preserves cart test witness and holds wishlist response until explicit release', async () => {
  const f = await createTransport('CP-035');
  try {
    f.action({ operation: 'arm', fail: true });
    const reply = fetch(f.url + '/api/wishlist/items', { method: 'POST', headers: { ...f.headers, 'content-type': 'application/json' }, body: JSON.stringify({ productId: 1 }) });
    while (!f.snapshot().pending) await new Promise(resolve => setTimeout(resolve, 5));
    assert.deepEqual(f.snapshot().wishlist, [2]);
    f.action({ operation: 'release' });
    assert.equal((await reply).status, 500);
    assert.deepEqual(f.snapshot().wishlist, [2]);
    assert.equal((await fetch(f.url + '/api/wishlist/items', { method: 'POST', headers: { ...f.headers, 'content-type': 'application/json' }, body: JSON.stringify({ productId: 1 }) })).status, 200);
    assert.deepEqual(f.snapshot().wishlist, [2, 1]);
  } finally { await f.close(); }
});
test('cart deletion only removes selected line; fixture rejects invalid cases and operations', async () => {
  assert.rejects(createTransport('CP-056'));
  const f = await createTransport('CP-020');
  try {
    assert.equal(f.snapshot().cart.length, 2);
    await fetch(f.url + '/api/cart/items/1', { method: 'DELETE', headers: f.headers });
    assert.deepEqual(f.snapshot().cart, [{ productId: 2, quantity: 2 }]);
    assert.throws(() => f.action({ operation: 'arbitrary' }));
  } finally { await f.close(); }
});
test('fixture config and mutations require secret and reject foreign browser origins', async () => {
  const f = await createTransport('CP-010');
  try {
    assert.equal((await fetch(f.url + '/__qa_ui/config')).status, 404);
    f.allowOrigin('http://127.0.0.1:8765');
    assert.equal((await fetch(f.url + '/__qa_ui/config', { headers: { ...f.headers, Origin: 'https://foreign.test' } })).status, 404);
    const response = await fetch(f.url + '/__qa_ui/config', { headers: { ...f.headers, Origin: 'http://127.0.0.1:8765' } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), 'http://127.0.0.1:8765');
  } finally { await f.close(); }
});
test('transport serves explicit query fixtures and records the observed request, not a replacement search algorithm', async () => {
  const f = await createTransport('CP-011');
  try {
    const full = await fetch(f.url + '/api/products', { headers: f.headers }).then(reply => reply.json());
    assert.equal(full.length, 3);
    const matched = await fetch(f.url + '/api/products?search=SaNdAl', { headers: f.headers }).then(reply => reply.json());
    assert.deepEqual(matched.map(row => row.id), [1]);
    assert.equal((await fetch(f.url + '/api/products?search=UNRECOGNIZED', { headers: f.headers })).status, 400);
    assert.ok(f.snapshot().requests.some(row => row.search === 'SaNdAl'));
  } finally { await f.close(); }
});
test('direct mount probe retains only validated codes, never arbitrary browser payloads', async () => {
  const f = await createTransport('CP-010');
  try {
    f.action({ operation: 'mount-probe', value: { phase: 'html', code: null, rootChildren: 0, overlay: false } });
    assert.equal(f.snapshot().mountProbe.phase, 'html');
    assert.throws(() => f.action({ operation: 'mount-probe', value: { phase: 'SECRET', code: null, rootChildren: 0, overlay: false } }));
    assert.doesNotMatch(JSON.stringify(f.snapshot().mountProbe), /SECRET/);
  } finally { await f.close(); }
});
test('behavior probe rejects malformed types and stores only the fixed projection', async () => {
  const f = await createTransport('CP-010');
  const value = { entry: 'smoke', selectorCount: 1, visible: true, domNameContains: true, domPriceMatches: true,
    driverTextType: 'string', driverTextLength: 20, driverNameContains: true, driverPriceMatches: true,
    aliasTextType: 'string', aliasTextLength: 20, aliasNameContains: true, ignored: 'PRIVATE_TOKEN' };
  try {
    f.action({ operation: 'behavior-probe', value });
    assert.equal(f.snapshot().behaviorProbe.entry, 'smoke');
    assert.doesNotMatch(JSON.stringify(f.snapshot().behaviorProbe), /PRIVATE_TOKEN/);
    assert.throws(() => f.action({ operation: 'behavior-probe', value: { ...value, selectorCount: 'secret' } }));
  } finally { await f.close(); }
});
