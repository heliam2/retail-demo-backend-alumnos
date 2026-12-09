const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { once } = require("node:events");
const request = require("supertest");
const { customer, registrant, products, updatedProduct, updatedProfile, syntheticState } = require("./v137-data");

const routes = {
  register: "/api/auth/register",
  login: "/api/auth/login",
  profile: "/api/auth/me",
  password: "/api/auth/password",
  address: (id) => `/api/addresses/${id}`,
  cart: "/api/cart",
  cartItems: "/api/cart/items",
  cartItem: (id) => `/api/cart/items/${id}`,
  quote: "/api/orders/quote",
  checkout: "/api/orders/checkout",
  orders: "/api/orders",
  order: (id) => `/api/orders/${id}`,
  product: (id) => `/api/products/${id}`,
  reviews: "/api/reviews",
  review: (id) => `/api/reviews/${id}`,
  productReviews: (id) => `/api/reviews/product/${id}`,
};

function loadApp(load) {
  const initial = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-only-v137-synthetic-secret";
  try {
    return load();
  } finally {
    if (initial === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = initial;
  }
}

async function loopback(app) {
  const server = http.createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    api: request(`http://127.0.0.1:${server.address().port}`),
    close: () => new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    }),
  };
}

const fixturePrefix = "qa-retail-v137-";
const project = path.resolve(__dirname, "../..");

function removeFixture(directory, tempRoot) {
  const resolved = fs.realpathSync(directory);
  if (path.dirname(resolved) !== tempRoot || !path.basename(resolved).startsWith(fixturePrefix)) {
    throw new Error("Refusing to remove a path outside the QA Retail test fixtures");
  }
  const dependencyLink = path.join(resolved, "node_modules");
  if (fs.lstatSync(dependencyLink, { throwIfNoEntry: false })?.isSymbolicLink()) {
    fs.unlinkSync(dependencyLink);
  }
  fs.rmSync(resolved, { recursive: true });
}

async function isolatedApi(state) {
  const tempRoot = fs.realpathSync(os.tmpdir());
  const directory = fs.mkdtempSync(path.join(tempRoot, fixturePrefix));
  try {
    const source = path.join(directory, "src");
    fs.cpSync(path.join(project, "src"), source, { recursive: true });
    fs.symlinkSync(fs.realpathSync(path.join(project, "node_modules")), path.join(directory, "node_modules"), "junction");
    const data = path.join(directory, "data.json");
    fs.writeFileSync(data, JSON.stringify(state));
    const service = await loopback(loadApp(() => require(path.join(source, "app.js"))));
    const db = require(path.join(source, "db.js"));
    return {
      api: service.api,
      disk: () => JSON.parse(fs.readFileSync(data, "utf8")),
      prepareProduct: (id, fields) => {
        const product = db.getState().products.find((item) => item.id === id);
        if (!product || Object.keys(fields).some((field) => !["name", "price", "stock"].includes(field))) {
          throw new Error("Invalid synthetic catalogue fixture");
        }
        // Arrange data in the live disposable copy; product routes are not part of setup.
        Object.assign(product, fields);
        db.persist();
      },
      close: async () => {
        try {
          await service.close();
        } finally {
          removeFixture(directory, tempRoot);
        }
      },
    };
  } catch (error) {
    removeFixture(directory, tempRoot);
    throw error;
  }
}

async function login(api, user = customer) {
  return api.post(routes.login).send({ email: user.email, password: user.password }).expect(200);
}

async function token(api, user = customer) {
  return (await login(api, user)).body.token;
}

function authorized(api, method, route, credential) {
  return api[method](route).auth(credential, { type: "bearer" });
}

module.exports = {
  routes, customer, registrant, products, updatedProduct, updatedProfile,
  syntheticState, loadApp, loopback, isolatedApi, login, token, authorized,
};
