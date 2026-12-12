const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { once } = require("node:events");
const { createHash, randomUUID } = require("node:crypto");
const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { customer, registrant, products, updatedProduct, updatedProfile, syntheticState } = require("../helpers/v137-data");
const delivery = require("./delivery-data.cjs");

const main = products.main;
const detailMarker = "mock dependency exception (synthetic password and token markers)";
const kinds = new Set(["integration", "component", "coupon-quote", "coupon-use", "coupon-component"]);
const presets = new Set(["empty", "one", "two", "cart-limit", "half-up", "review-eligible", "review-list", "address-edit"]);
const sha = (content) => createHash("sha256").update(content).digest("hex");
const unexpired = "2099-01-01T00:00:00.000Z";

async function listen(app) {
  const server = http.createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    url: "http://127.0.0.1:" + server.address().port,
    close: () => new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeIdleConnections();
    }),
  };
}

function clearCopy(directory, parent) {
  const resolved = fs.realpathSync(directory);
  if (path.dirname(resolved) !== parent || !path.basename(resolved).startsWith("scenario-")) {
    throw new Error("Unexpected scenario directory");
  }
  const junction = path.join(resolved, "node_modules");
  if (fs.lstatSync(junction, { throwIfNoEntry: false })?.isSymbolicLink()) fs.unlinkSync(junction);
  for (const filename of Object.keys(require.cache)) {
    if (filename.startsWith(resolved + path.sep)) delete require.cache[filename];
  }
  fs.rmSync(resolved, { recursive: true });
}

function withSecret(secret, load) {
  const old = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;
  try { return load(); }
  finally {
    if (old === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = old;
  }
}

function prepareState(preset) {
  const quantity = { one: 1, two: 2, "cart-limit": 2, "half-up": 1 }[preset];
  const state = syntheticState(quantity ? [{ productId: main.id, quantity }] : []);
  if (preset === "address-edit") {
    state.addresses[customer.id] = [{ id: state.nextIds.address++, ...delivery.address }];
  }
  if (preset === "half-up") {
    state.products[0].price = 8945;
    state.coupons = [{
      code: "V137HALFUP10", active: true, expiresAt: unexpired, minOrderAmount: 0, discountPercent: 10,
    }];
  }
  if (preset === "review-eligible" || preset === "review-list") {
    state.orders = [{
      id: state.nextIds.order++, userId: customer.id, status: "pagado",
      items: [{ productId: main.id, name: main.name, unitPrice: main.price, quantity: 1 }],
    }];
  }
  if (preset === "review-list") {
    state.reviews = [
      { id: 21, productId: main.id, userId: customer.id, rating: 2, comment: "Synthetic first review" },
      { id: 31, productId: products.second.id, userId: customer.id, rating: 1, comment: "Synthetic other product review" },
      { id: 22, productId: main.id, userId: 103, rating: 5, comment: "Synthetic second review" },
    ];
  }
  return state;
}

function prepareCouponQuote({ subtotal, active, valid }) {
  if (![10000, 20000, 9999].includes(subtotal) || ![true, false, null].includes(active) || typeof valid !== "boolean") {
    throw new Error("Invalid quote fixture");
  }
  return {
    users: [{ id: 1, role: "customer" }],
    products: [{ id: 1, price: subtotal, stock: 10 }],
    carts: { 1: [{ productId: 1, quantity: 1 }] },
    coupons: active === null ? [] : [{
      code: "QUOTE10", active, expiresAt: valid ? unexpired : "2000-01-01T00:00:00.000Z",
      minOrderAmount: 10000, discountPercent: 10,
    }],
    orders: [],
  };
}

function prepareCouponUse() {
  const state = syntheticState();
  const user = { id: 27, email: "cp027-customer@example.test", password: bcrypt.hashSync("Synthetic123!", 8),
    name: "CP-027 Customer", role: "customer" };
  state.users = [user, { ...user, id: 28, email: "cp027-new-customer@example.test" }];
  state.products = [{ id: 1, name: "Synthetic coupon product", price: 45990, stock: 10 }];
  state.coupons = [{ code: "CP027-ONCE", discountPercent: 10, minOrderAmount: 0,
    expiresAt: unexpired, active: true, singleUse: true }];
  state.carts = { 27: [{ productId: 1, quantity: 1 }], 28: [{ productId: 1, quantity: 1 }] };
  return state;
}

function installModuleDouble(source, relative, exports) {
  const id = require.resolve(path.join(source, relative));
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

async function startScenario(root, project, input, observeSensitive = () => {}, signal) {
  if (['ui-component', 'ui-integration', 'ui-smoke'].includes(input.kind)) {
    return require('./ui-fixtures.cjs').startUIScenario(root, project, input, observeSensitive, signal);
  }
  const { kind, preset = "empty", quote } = input;
  if (!kinds.has(kind) || !presets.has(preset)) throw new Error("Unknown fixture");
  const directory = fs.mkdtempSync(path.join(root, "scenario-"));
  const source = path.join(directory, "src");
  const diskPath = path.join(directory, "data.json");
  const jwtSecret = randomUUID();
  observeSensitive(jwtSecret); // Reporting only: exact-value scanning; never persisted or logged.
  const originalNow = Date.now;
  const originalError = console.error;
  let writes = 0;
  let fault = false;
  let cartReads = [];
  let service;
  try {
    fs.cpSync(path.join(project, "src"), source, { recursive: true });
    fs.symlinkSync(fs.realpathSync(path.join(project, "node_modules")), path.join(directory, "node_modules"), "junction");
    let db, setupToken, otherSetupToken;
    const state = kind === "coupon-quote" ? prepareCouponQuote(quote) :
      kind === "coupon-use" ? prepareCouponUse() : prepareState(preset);
    for (const user of state.users) {
      for (const key of ["name", "email", "password", "phone", "birthDate", "rut"]) {
        if (typeof user[key] === "string") observeSensitive(user[key]);
      }
    }

    if (kind === "component") {
      db = {
        getState: () => {
          if (fault) { fault = false; throw new Error(detailMarker); }
          return state;
        },
        persist: () => { writes++; },
      };
      installModuleDouble(source, "db.js", db);
    } else if (kind !== "coupon-component") {
      fs.writeFileSync(diskPath, JSON.stringify(state));
    }

    let app;
    if (kind === "coupon-component") {
      const offset = "repositories/";
      installModuleDouble(source, offset + "cart.repository.js", {
        getItems(...args) { cartReads.push(args); return [{ productId: 1, quantity: 1 }]; },
      });
      installModuleDouble(source, offset + "product.repository.js", { findAll: () => [{ id: 1, price: 10000 }] });
      installModuleDouble(source, offset + "coupon.repository.js", { findAll: () => [{
        code: "UNICO10", active: true, expiresAt: unexpired, minOrderAmount: 10000, discountPercent: 10, singleUse: true,
      }] });
      installModuleDouble(source, offset + "order.repository.js", { findAllByUser: () => [{
        id: 1, userId: 27, status: "pagado", couponApplied: "UNICO10",
      }] });
      installModuleDouble(source, offset + "unit-of-work.js", { runInTransaction: () => undefined });
      app = express();
      app.use(express.json());
      app.use("/api/orders", withSecret(jwtSecret, () => require(path.join(source, "routes/orders.routes.js"))));
      setupToken = jwt.sign({ id: 27, role: "customer" }, jwtSecret);
    } else {
      app = withSecret(jwtSecret, () => require(path.join(source, "app.js")));
      db = require(path.join(source, "db.js"));
      if (kind === "coupon-quote") setupToken = jwt.sign(state.users[0], jwtSecret);
      if (kind === "coupon-use") {
        setupToken = jwt.sign({ id: 27, role: "customer" }, jwtSecret);
        otherSetupToken = jwt.sign({ id: 28, role: "customer" }, jwtSecret);
      }
    }
    service = await listen(app);
    for (const token of [setupToken, otherSetupToken]) if (token) observeSensitive(token);
    const initialHash = state.users.find((user) => user.id === customer.id)?.password;
    return {
      metadata: {
        baseUrl: service.url + "/api", customer, registrant, products, updatedProduct, updatedProfile,
        clock: originalNow(), setupToken, otherSetupToken,
        address: state.addresses?.[customer.id]?.[0], updatedStreet: delivery.updatedStreet, shipping: delivery.shipping,
      },
      snapshot() {
        if (kind === "coupon-component") return { cartReads };
        if (kind === "component") {
          return { accounts: state.users.length, hashChanged: state.users.find((u) => u.id === customer.id)?.password !== initialHash, writes };
        }
        const disk = fs.readFileSync(diskPath, "utf8");
        const { carts, orders, reviews, users, addresses, wishlists } = JSON.parse(disk);
        return {
          carts, orders, reviews, addresses, wishlists,
          users: users.map(({ id, email, name, role, phone, birthDate }) => ({ id, email, name, role, phone, birthDate })),
          liveOrderCount: db.getState().orders.length,
          diskSha: sha(disk), stateSha: sha(JSON.stringify(JSON.parse(disk))),
        };
      },
      setClock(time) {
        if (kind !== "integration" || !Number.isSafeInteger(time) || time < 0) throw new Error("Invalid test clock");
        Date.now = () => time;
      },
      prepareProduct({ id, fields }) {
        if (kind !== "integration" || !fields || Object.keys(fields).some((key) => !["name", "price", "stock"].includes(key))) {
          throw new Error("Invalid catalogue fixture");
        }
        const product = db.getState().products.find((item) => item.id === id);
        if (!product) throw new Error("Unknown fixture product");
        Object.assign(product, fields);
        db.persist();
      },
      failNextStateRead() {
        if (kind !== "component") throw new Error("Fault requires a component fixture");
        fault = true;
        console.error = (...args) => {
          if (args[0]?.message !== detailMarker) originalError(...args);
        };
        return { marker: detailMarker };
      },
      previousCouponUse() {
        if (kind !== "coupon-use") throw new Error("Wrong coupon fixture");
        require(path.join(source, "repositories/order.repository.js")).create(27, {
          status: "pagado", couponApplied: "CP027-ONCE", discount: 4599,
        });
      },
      async close() {
        Date.now = originalNow;
        console.error = originalError;
        try { await service.close(); }
        finally { clearCopy(directory, root); }
      },
    };
  } catch (error) {
    Date.now = originalNow;
    try { await service?.close(); }
    finally { clearCopy(directory, root); }
    throw error;
  }
}

async function startController(root, project, secret, observeSensitive) {
  const app = express();
  let current;
  let starting;
  let retained = false;
  const cancellation = new AbortController();
  let busy = false;
  const releaseOperation = () => { busy = false; };
  let created = 0;
  let closed = 0;
  const diagnostics = new Map();
  const setCurrent = (scenario) => { current = scenario; };
  app.use((req, res, next) => req.get("x-v137-fixture") === secret ? next() : res.sendStatus(404));
  app.use(express.json({ limit: "16kb" }));
  async function closeScenario() {
    if (!current) return;
    const probe = current.diagnostic?.();
    if (probe) diagnostics.set(created, probe);
    await current.close();
    setCurrent(undefined);
    closed++;
  }
  app.post("/fixture", async (req, res) => {
    if (busy) return res.status(409).json({ error: "A fixture operation is already in progress" });
    busy = true;
    const { action, ...input } = req.body || {};
    try {
      if (action === "start") {
        if (current) return res.status(409).json({ error: "Previous scenario fixture is still active" });
        const operation = startScenario(root, project, input, observeSensitive, cancellation.signal);
        starting = operation;
        try { setCurrent(await operation); }
        finally { if (starting === operation) starting = null; }
        created++;
        return res.json(current.metadata);
      }
      if (action === "close") { await closeScenario(); return res.json({ ok: true }); }
      if (!current) return res.status(409).json({ error: "No active scenario fixture" });
      if (action === "snapshot") return res.json(current.snapshot());
      if (action === 'ui-action') { current.uiAction(input); return res.json({ ok: true }); }
      if (action === "clock") current.setClock(input.time);
      else if (action === "product") current.prepareProduct(input);
      else if (action === "fail-next-state") return res.json(current.failNextStateRead());
      else if (action === "previous-coupon-use") current.previousCouponUse();
      else return res.sendStatus(404);
      return res.json({ ok: true });
    } catch (error) {
      if (error.code === 'QA_UI_RETAINED') retained = true;
      // Error text stays diagnostic only; never reflect a request or fixture payload.
      return res.status(500).json({ error: "Fixture action failed: " + (error.code || error.message) });
    } finally {
      releaseOperation();
    }
  });
  const server = await listen(app);
  return {
    url: server.url,
    secret,
    counts: () => ({ created, closed }),
    diagnostics: () => [...diagnostics.values()],
    interrupt: () => cancellation.abort(),
    async close() {
      cancellation.abort();
      if (starting) { try { await starting; } catch { /* startup records retained resources */ } }
      try { await closeScenario(); }
      finally { await server.close(); }
      if (retained) throw new Error('Owned UI startup resources retained');
    },
  };
}

module.exports = { startController };
