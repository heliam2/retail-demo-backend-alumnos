const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { once } = require("node:events");
const jwt = require("jsonwebtoken");
const request = require("supertest");

const customer = { id: 1, role: "customer" };
const couponCode = "QUOTE10";
const fixturePrefix = "coupon-quote-fixture-";
const validCoupon = {
  code: couponCode,
  active: true,
  expiresAt: "2099-01-01T00:00:00.000Z",
  minOrderAmount: 10000,
  discountPercent: 10,
};

async function quote({ subtotal = 20000, coupon = validCoupon } = {}) {
  const parent = fs.realpathSync(__dirname);
  const fixture = fs.mkdtempSync(path.join(parent, fixturePrefix));
  let server;

  try {
    // The real db.js resolves data.json relative to src, not the process cwd.
    const src = path.join(fixture, "src");
    fs.cpSync(path.join(parent, "../../../src"), src, { recursive: true });
    const dataFile = path.join(fixture, "data.json");
    const data = JSON.stringify({
      users: [customer],
      products: [{ id: 1, price: subtotal, stock: 10 }],
      carts: { [customer.id]: [{ productId: 1, quantity: 1 }] },
      coupons: coupon ? [coupon] : [],
      orders: [],
    });
    fs.writeFileSync(dataFile, data);

    // The copied app uses a synthetic key rather than any local environment secret.
    const secret = "coupon-quote-fixture-only";
    const env = jest.replaceProperty(process, "env", { ...process.env, JWT_SECRET: secret });
    try {
      server = http.createServer(require(path.join(src, "app")));
    } finally {
      env.restore();
    }
    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    const token = jwt.sign(customer, secret);
    const response = await request(`http://127.0.0.1:${server.address().port}`)
      .post("/api/orders/quote")
      .set("Authorization", `Bearer ${token}`)
      .send({ couponCode });
    expect(fs.readFileSync(dataFile, "utf8")).toBe(data);
    return response;
  } finally {
    try {
      if (server?.listening) {
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      }
    } finally {
      const target = fs.realpathSync(fixture);
      if (path.dirname(target) !== parent || !path.basename(target).startsWith(fixturePrefix)) {
        throw new Error("Refusing to remove a directory outside the coupon quote fixtures");
      }
      fs.rmSync(target, { recursive: true, force: true });
    }
  }
}

test("CP-024: Aplicar cupón válido — applies the discount, recalculates VAT and returns the updated total", async () => {
  const { status, body } = await quote();

  expect(status).toBe(200);
  expect(body).toMatchObject({ subtotal: 20000, couponApplied: couponCode, discount: 2000, tax: 3420 });
  expect(Number.isInteger(body.shipping)).toBe(true);
  expect(body.total).toBe(21420 + body.shipping);
});

test("CP-025: Aceptar subtotal exactamente igual al mínimo del cupón — accepts a subtotal exactly equal to the coupon minimum", async () => {
  const { status, body } = await quote({ subtotal: validCoupon.minOrderAmount });

  expect(status).toBe(200);
  expect(body).toMatchObject({ subtotal: 10000, couponApplied: couponCode, discount: 1000 });
});

test.each([
  ["active, unexpired, meets minimum", true, true, true, 200],
  ["active, unexpired, below minimum", true, true, false, 400],
  ["active, expired, meets minimum", true, false, true, 400],
  ["active, expired, below minimum", true, false, false, 400],
  ["inactive, unexpired, meets minimum", false, true, true, 400],
  ["inactive, unexpired, below minimum", false, true, false, 400],
  ["inactive, expired, meets minimum", false, false, true, 400],
  ["inactive, expired, below minimum", false, false, false, 400],
  ["coupon does not exist", null, null, true, 400],
])("CP-026: Evaluar combinaciones de condiciones de cupón — validates coupon conditions: %s", async (_scenario, active, unexpired, meetsMinimum, expectedStatus) => {
  const coupon = active === null ? null : {
    ...validCoupon,
    active,
    expiresAt: unexpired ? validCoupon.expiresAt : "2000-01-01T00:00:00.000Z",
  };
  const subtotal = meetsMinimum ? 20000 : validCoupon.minOrderAmount - 1;
  const { status, body } = await quote({ subtotal, coupon });

  expect(status).toBe(expectedStatus);
  if (expectedStatus === 200) {
    expect(body).toMatchObject({ couponApplied: couponCode, discount: 2000 });
  } else {
    expect(body).toEqual({ error: expect.stringMatching(/\S/) });
  }
});
