const express = require("express");
const jwt = require("jsonwebtoken");
const request = require("supertest");

jest.mock("../../../src/repositories/cart.repository", () => ({ getItems: jest.fn() }));
jest.mock("../../../src/repositories/product.repository", () => ({ findAll: jest.fn() }));
jest.mock("../../../src/repositories/coupon.repository", () => ({ findAll: jest.fn() }));
jest.mock("../../../src/repositories/order.repository", () => ({ findAllByUser: jest.fn() }));
jest.mock("../../../src/repositories/unit-of-work", () => ({ runInTransaction: jest.fn() }));

const cartRepo = require("../../../src/repositories/cart.repository");
const productRepo = require("../../../src/repositories/product.repository");
const couponRepo = require("../../../src/repositories/coupon.repository");
const orderRepo = require("../../../src/repositories/order.repository");
const { JWT_SECRET } = require("../../../src/middleware/auth.middleware");
const ordersRoutes = require("../../../src/routes/orders.routes");

const app = express();
app.use(express.json());
app.use("/api/orders", ordersRoutes);

describe("POST /api/orders/quote — component", () => {
  beforeEach(() => {
    jest.clearAllMocks();

    const customerId = 27;
    const couponCode = "UNICO10";
    cartRepo.getItems.mockReturnValue([{ productId: 1, quantity: 1 }]);
    productRepo.findAll.mockReturnValue([{ id: 1, price: 10000 }]);
    couponRepo.findAll.mockReturnValue([{
      code: couponCode,
      active: true,
      expiresAt: "2099-01-01T00:00:00.000Z",
      minOrderAmount: 10000,
      discountPercent: 10,
      singleUse: true,
    }]);
    // Synthetic completed order represents the previous redemption by this customer.
    // The route does not currently consult this history; that is the gap under test.
    orderRepo.findAllByUser.mockReturnValue([{
      id: 1,
      userId: customerId,
      status: "pagado",
      couponApplied: couponCode,
    }]);
  });

  test("CP-027: Rechazar segundo uso de cupón único o campaña general — (attached matrix v1.37): rejects a second use without another discount", async () => {
    const customerId = 27;
    const token = jwt.sign({ id: customerId, role: "customer" }, JWT_SECRET);

    const baseline = await request(app)
      .post("/api/orders/quote")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(baseline.status).toBe(200);
    expect(baseline.body.discount).toBe(0);
    expect(cartRepo.getItems).toHaveBeenCalledWith(customerId);

    const response = await request(app)
      .post("/api/orders/quote")
      .set("Authorization", `Bearer ${token}`)
      .send({ couponCode: "UNICO10" });

    expect({ status: response.status, body: response.body }).toEqual({
      status: 400,
      body: { error: expect.any(String) },
    });
  });
});
