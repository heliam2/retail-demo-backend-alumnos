const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const express = require('express');
const { randomUUID } = require('node:crypto');
const { ResourceOwner, listen, closeServer, startBrowser, startFrontend, removeOwnedTree } = require('./ui-runtime.cjs');
const UI_CASES = ['010','011','020','035','036','070'].map(id => 'CP-' + id);

// This is a transport double, not a copy of the product's store or pricing rules.
async function createTransport(cp, observeSensitive = () => {}, secret = randomUUID()) {
  if (!UI_CASES.includes(cp)) throw new Error('Unknown UI fixture case');
  const token = randomUUID(); observeSensitive(token);
  observeSensitive(secret);
  let allowedOrigin;
  const user = { id: 101, name: 'Synthetic UI customer', email: 'ui-customer@example.test', role: 'customer' };
  observeSensitive(user.name); observeSensitive(user.email);
  const products = [
    { id: 1, name: 'Sandalias de prueba', category: 'Calzado', price: 18990, stock: 20 },
    { id: 2, name: 'Zapatillas de prueba', category: 'Calzado', price: 45990, stock: 20 },
    { id: 3, name: 'Producto agotado', category: 'Calzado', price: 9990, stock: 0 },
  ].map(product => ({ ...product, description: 'Synthetic product description', imageUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' }));
  let cart = cp === 'CP-020' ? [{ productId: 1, quantity: 1 }, { productId: 2, quantity: 2 }] : [];
  let wishlist = cp === 'CP-036' ? [1,2] : [2];
  let armed = null, pending = null, mountProbe = null, behaviorProbe = null;
  const knownSearches = ['sandal', 'SaNdAl'];
  const requests = [];
  const app = express();
  app.use((req, res, next) => {
    if (req.get('x-qa-fixture') !== secret || (req.get('Origin') && req.get('Origin') !== allowedOrigin)) return res.sendStatus(404);
    if (req.get('Origin')) res.set('Access-Control-Allow-Origin', allowedOrigin);
    res.set('Access-Control-Allow-Headers', 'content-type,authorization,x-qa-fixture');
    res.set('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS'); if (req.method === 'OPTIONS') return res.sendStatus(204); next(); });
  app.use(express.json({ limit: '8kb' }));
  app.use((req, res, next) => { if (req.path.startsWith('/api/')) requests.push({ method: req.method, path: req.path,
    search: req.query.search ? knownSearches.includes(req.query.search) ? req.query.search : 'unrecognized' : null }); next(); });
  const items = () => cart.map(item => ({ ...item, product: products.find(p => p.id === item.productId),
    lineTotal: products.find(p => p.id === item.productId).price * item.quantity }));
  app.get('/__qa_ui/config', (req, res) => res.json({ cp, products, token, user,
    authenticated: ['CP-020','CP-035','CP-036'].includes(cp) }));
  app.get('/api/products', (req, res) => {
    // Named response fixtures describe the external boundary; real search rules are tested separately through Karate API.
    if (['sandal', 'SaNdAl'].includes(req.query.search)) return res.json([products[0]]);
    if (req.query.search || (req.query.category && req.query.category !== 'Calzado')) return res.status(400).json({ error: 'Unknown query fixture' });
    return res.json(products);
  });
  app.get('/api/products/:id/availability', (req, res) => res.json([{ storeId: 1, storeName: 'Synthetic physical store', qty: 40 }]));
  app.get('/api/products/:id', (req, res) => res.json(products.find(p => p.id === +req.params.id) || null));
  app.get('/api/auth/me', (req, res) => res.json(user));
  app.get('/api/cart', (req, res) => res.json({ items: items() }));
  app.post('/api/cart/items', (req, res) => {
    const { productId, quantity } = req.body;
    const product = products.find(p => p.id === productId), line = cart.find(item => item.productId === productId);
    if (!product || (line?.quantity || 0) + quantity > product.stock) return res.status(409).json({ error: 'Stock insuficiente' });
    if (line) line.quantity += quantity; else cart.push({ productId, quantity });
    res.json({ items: items() });
  });
  app.delete('/api/cart/items/:id', (req, res) => { cart = cart.filter(item => item.productId !== +req.params.id); res.json({ items: items() }); });
  app.post('/api/orders/quote', (req, res) => { const subtotal = items().reduce((sum, item) => sum + item.lineTotal, 0);
    res.json({ subtotal, discount: 0, tax: 0, shipping: 0, total: subtotal }); });
  app.get('/api/wishlist', (req, res) => res.json({ items: products.filter(p => wishlist.includes(p.id)) }));
  function mutateWishlist(req, res, remove) {
    const id = remove ? +req.params.id : req.body.productId;
    const complete = fail => {
      if (fail) return res.status(500).json({ error: 'No se pudo actualizar favorito' });
      wishlist = remove ? wishlist.filter(value => value !== id) : [...new Set([...wishlist, id])];
      return res.json({ items: products.filter(p => wishlist.includes(p.id)) });
    };
    if (armed) { const instruction = armed; armed = null; pending = { complete: () => complete(instruction.fail) }; }
    else complete(false);
  }
  app.post('/api/wishlist/items', (req, res) => mutateWishlist(req, res, false));
  app.delete('/api/wishlist/items/:id', (req, res) => mutateWishlist(req, res, true));
  app.get('/api/reviews/product/:id', (req, res) => res.json({ reviews: [], average: null, count: 0 }));
  app.post('/api/shipping/quote', (req, res) => res.json({ cost: 0, etaLabel: '15 días', etaDays: 15 }));
  app.use((req, res) => res.sendStatus(404));
  const server = http.createServer(app), url = await listen(server);
  return { url, headers: { 'x-qa-fixture': secret },
    allowOrigin(value) { allowedOrigin = require('./ui-runtime.cjs').assertOrigin(value); },
    snapshot: () => ({ cart: cart.map(item => ({ ...item })), wishlist: [...wishlist], pending: Boolean(pending),
      requests: [...requests], mountProbe, behaviorProbe }),
    action(input) {
      if (input.operation === 'behavior-probe') {
        const value = input.value;
        const flags = ['visible','domNameContains','domPriceMatches','driverNameContains','driverPriceMatches','aliasNameContains'];
        const counts = ['selectorCount','driverTextLength','aliasTextLength'];
        const types = ['driverTextType','aliasTextType'];
        if (!value || !['smoke','mount','missing'].includes(value.entry) || flags.some(key => typeof value[key] !== 'boolean') ||
          counts.some(key => !Number.isSafeInteger(value[key]) || value[key] < 0 || value[key] > 10000) ||
          types.some(key => !['string','object','number','undefined','other'].includes(value[key]))) throw new Error('Invalid behavior diagnostic');
        behaviorProbe = Object.fromEntries(['entry',...flags,...counts,...types].map(key => [key, value[key]]));
      }
      else if (input.operation === 'mount-probe') {
        const value = input.value;
        if (!value || !['missing','html','config-request','render-request','mounted','module-error'].includes(value.phase) ||
          ![null,'TypeError','SyntaxError','ReferenceError','RangeError','Error','module-error'].includes(value.code) ||
          !Number.isSafeInteger(value.rootChildren) || value.rootChildren < 0 || typeof value.overlay !== 'boolean') throw new Error('Invalid mount diagnostic');
        mountProbe = { phase: value.phase, code: value.code, rootChildren: value.rootChildren, overlay: value.overlay };
      }
      else if (input.operation === 'arm' && !armed && !pending && typeof input.fail === 'boolean') armed = { fail: input.fail };
      else if (input.operation === 'release' && pending) { const held = pending; pending = null; held.complete(); }
      else throw new Error('Invalid controlled transport action');
    },
    close: () => closeServer(server),
  };
}
async function startUIScenario(root, project, input, observeSensitive, signal) {
  const cp = input.preset;
  if (!UI_CASES.includes(cp)) throw new Error('Unknown UI scenario');
  const owner = new ResourceOwner(signal);
  const directory = fs.mkdtempSync(path.join(root, 'ui-'));
  owner.addCleanup(async () => removeOwnedTree(directory, root));
  let frontend;
  try {
    const original = path.resolve(project, '../retail-demo-frontend-alumnos');
    frontend = path.join(directory, 'frontend'); fs.mkdirSync(frontend);
    for (const name of ['src', 'tests/karate-ui']) fs.cpSync(path.join(original, name), path.join(frontend, name), { recursive: true });
    for (const name of ['package.json', 'postcss.config.js', 'tailwind.config.js']) fs.copyFileSync(path.join(original, name), path.join(frontend, name));
    fs.symlinkSync(fs.realpathSync(path.join(original, 'node_modules')), path.join(frontend, 'node_modules'), 'junction');
    owner.addCleanup(async () => fs.unlinkSync(path.join(frontend, 'node_modules')));
    const secret = randomUUID(); observeSensitive(secret);
    const transport = await createTransport(cp, observeSensitive, secret); owner.add(() => transport.close());
    const origin = await startFrontend(owner, frontend, transport.url + '/api', secret);
    transport.allowOrigin(origin);
    const resources = {};
    const driver = await startBrowser(owner, directory, [origin, transport.url], secret, (category, status) => {
      const key = category + ':' + status; resources[key] = (resources[key] || 0) + 1;
    });
    return { metadata: { baseUrl: transport.url + '/api', uiUrl: origin + '/tests/karate-ui/' + (input.kind === 'ui-smoke' ? 'smoke.html' : 'index.html'), driver },
      snapshot: transport.snapshot, uiAction: transport.action,
      diagnostic: () => transport.snapshot().mountProbe ? { mountState: transport.snapshot().mountProbe,
        behavior: transport.snapshot().behaviorProbe, resources: { ...resources } } : null,
      async close() { const report = await owner.close(); if (!report.closed) throw new Error('Owned UI cleanup incomplete'); } };
  } catch (error) { const report = await owner.close(); if (!report.closed) { const retained = new Error('Owned UI startup cleanup incomplete'); retained.code = 'QA_UI_RETAINED'; throw retained; } throw error; }
}
module.exports = { createTransport, startUIScenario, UI_CASES };
