const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const request = require("supertest");

// Load an unmocked application from an isolated copy so its real db.js writes
// to a disposable data.json, never to the working tree or a running server.
let fixtureDir;
let app;
let db;
let orderRepo;
let customerToken;
let newCustomerToken;

beforeAll(() => {
  fixtureDir = fs.mkdtempSync(path.join(__dirname, "cp027-"));
  fs.cpSync(path.join(__dirname, "../../../src"), path.join(fixtureDir, "src"), { recursive: true });
  db = require(path.join(fixtureDir, "src/db"));
  app = require(path.join(fixtureDir, "src/app"));
  orderRepo = require(path.join(fixtureDir, "src/repositories/order.repository"));
  const jwt = require("jsonwebtoken");
  const { JWT_SECRET } = require(path.join(fixtureDir, "src/middleware/auth.middleware"));

  const customer = {
    id: 27,
    email: "cp027-customer@example.test",
    password: bcrypt.hashSync("Synthetic123!", 8),
    name: "CP-027 Customer",
    role: "customer",
  };
  const state = db.getState();
  state.users.push(customer);
  state.users.push({
    ...customer,
    id: 28,
    email: "cp027-new-customer@example.test",
  });
  state.coupons.push({
    code: "CP027-ONCE",
    discountPercent: 10,
    minOrderAmount: 0,
    expiresAt: "2099-01-01T00:00:00.000Z",
    active: true,
    singleUse: true,
  });
  state.carts[customer.id] = [{ productId: 1, quantity: 1 }];
  state.carts[28] = [{ productId: 1, quantity: 1 }];
  db.persist();
  customerToken = jwt.sign({ id: customer.id, role: customer.role }, JWT_SECRET);
  newCustomerToken = jwt.sign({ id: 28, role: "customer" }, JWT_SECRET);
});

afterAll(() => {
  if (fixtureDir) fs.rmSync(fixtureDir, { recursive: true, force: true });
});

test("CP-027: Rechazar segundo uso de cupón único o campaña general — rejects a second redemption by the same customer without another discount", async () => {
  // A completed order is the documented precondition, created through the real
  // repository and persisted before the API request.
  orderRepo.create(27, {
    status: "pagado",
    couponApplied: "CP027-ONCE",
    discount: 4599,
  });
  expect(JSON.parse(fs.readFileSync(db.DATA_FILE, "utf8")).orders)
    .toEqual(expect.arrayContaining([expect.objectContaining({
      userId: 27,
      couponApplied: "CP027-ONCE",
    })]));

  const baseline = await request(app)
    .post("/api/orders/quote")
    .set("Authorization", `Bearer ${customerToken}`)
    .send({});
  expect(baseline.status).toBe(200);
  expect(baseline.body.discount).toBe(0);

  const secondUse = await request(app)
    .post("/api/orders/quote")
    .set("Authorization", `Bearer ${customerToken}`)
    .send({ couponCode: "CP027-ONCE" });

  expect(secondUse.status).toBe(400);
  expect(secondUse.body).toEqual({ error: expect.any(String) });
  expect(secondUse.body.discount).toBeUndefined();
  expect(db.getState().orders).toHaveLength(1);
});

test("CP-027: Rechazar segundo uso de cupón único o campaña general — permits the same active coupon for a customer who has not redeemed it", async () => {
  const firstUse = await request(app)
    .post("/api/orders/quote")
    .set("Authorization", `Bearer ${newCustomerToken}`)
    .send({ couponCode: "CP027-ONCE" });

  expect(firstUse.status).toBe(200);
  expect(firstUse.body.discount).toBeGreaterThan(0);
  expect(firstUse.body.couponApplied).toBe("CP027-ONCE");
});
