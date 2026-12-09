jest.mock("../../../src/db", () => ({ getState: jest.fn(), persist: jest.fn() }));

const db = require("../../../src/db");
const { routes, customer, products, syntheticState, loadApp, loopback, token, authorized } = require("../../helpers/v137");

let local;
let state;
let session;

beforeAll(async () => { local = await loopback(loadApp(() => require("../../../src/app"))); });
beforeEach(async () => {
  state = syntheticState();
  db.getState.mockReturnValue(state);
  db.persist.mockClear();
  session = await token(local.api);
});
afterAll(async () => { await local?.close(); });

test("CP-016: Impedir agregar producto agotado — rejects an out-of-stock product without adding it to the cart", async () => {
  const response = await authorized(local.api, "post", routes.cartItems, session)
    .send({ productId: products.soldOut.id, quantity: 1 });
  const cart = await authorized(local.api, "get", routes.cart, session).expect(200);
  expect({ status: response.status, items: cart.body.items, writes: db.persist.mock.calls.length })
    .toEqual({ status: 409, items: [], writes: 0 });
});

test.each([
  ["CP-017: Validar cantidad mínima y máxima según stock", 0, false],
  ["CP-017: Validar cantidad mínima y máxima según stock", 1, true],
  ["CP-017: Validar cantidad mínima y máxima según stock", 5, true],
  ["CP-017: Validar cantidad mínima y máxima según stock / CP-018: Mantener cantidad anterior si se supera el stock", 6, false],
])("%s — validates quantity %i against five in stock and preserves the line on rejection", async (_id, quantity, allowed) => {
  const productId = products.main.id;
  state.carts[customer.id] = [{ productId, quantity: 2 }];
  const response = await authorized(local.api, "put", routes.cartItem(productId), session).send({ quantity });
  const cart = await authorized(local.api, "get", routes.cart, session).expect(200);

  expect({
    validStatus: allowed ? response.status === 200 : response.status >= 400 && response.status < 500,
    items: cart.body.items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
    writes: db.persist.mock.calls.length,
  }).toEqual({
    validStatus: true,
    items: [{ productId, quantity: allowed ? quantity : 2 }],
    writes: Number(allowed),
  });
});

test("CP-022: Impedir checkout con carro vacío — rejects checkout with an empty cart and does not create an order", async () => {
  await authorized(local.api, "post", routes.checkout, session).send({}).expect(400);
  const orders = await authorized(local.api, "get", routes.orders, session).expect(200);

  expect(orders.body).toEqual([]);
  expect(db.persist).not.toHaveBeenCalled();
});

test("CP-028: Aplicar redondeo half-up en descuento e IVA — rounds discount and VAT half-up rather than to the nearest even peso", async () => {
  const productId = products.main.id;
  const couponCode = "V137HALFUP10";
  state.products.find(({ id }) => id === productId).price = 9945;
  state.carts[customer.id] = [{ productId, quantity: 1 }];
  state.coupons = [{
    code: couponCode, active: true, expiresAt: "2099-01-01T00:00:00.000Z",
    minOrderAmount: 0, discountPercent: 10,
  }];

  const { body } = await authorized(local.api, "post", routes.quote, session).send({ couponCode }).expect(200);

  // 994.5 rounds to 995; VAT on the remaining 8950 is 1700.5 and must round to 1701.
  expect(body).toMatchObject({ subtotal: 9945, discount: 995, couponApplied: couponCode, tax: 1701 });
});
