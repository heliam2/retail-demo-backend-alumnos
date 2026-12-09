const { routes, customer, products, updatedProduct, syntheticState, isolatedApi, token, authorized } = require("../../helpers/v137");

const cartLine = (product, quantity) => ({ productId: product.id, quantity });
const selectLines = (items) => items.map(({ productId, quantity }) => ({ productId, quantity }));
let local;

beforeEach(async () => {
  local = undefined;
  local = await isolatedApi(syntheticState());
});
afterEach(async () => {
  jest.restoreAllMocks();
  await local?.close();
});

async function add(session, product, quantity) {
  return authorized(local.api, "post", routes.cartItems, session).send(cartLine(product, quantity)).expect(201);
}

async function cart(session) {
  return (await authorized(local.api, "get", routes.cart, session).expect(200)).body;
}

test("CP-019: Actualizar ítem existente al agregar el mismo producto — adding the same product combines 2 + 1 in a single persisted line", async () => {
  const session = await token(local.api);
  await add(session, products.main, 2);
  await add(session, products.main, 1);

  const expected = [cartLine(products.main, 3)];
  expect(selectLines((await cart(session)).items)).toEqual(expected);
  expect(local.disk().carts[customer.id]).toEqual(expected);
});

test("CP-021: Conservar carro entre sesiones — a new authenticated session recovers the exact quantities saved by the previous session", async () => {
  const issued = Date.now();
  const clock = jest.spyOn(Date, "now").mockReturnValue(issued);
  const previous = await token(local.api);
  await add(previous, products.main, 1);
  await add(previous, products.second, 2);
  await authorized(local.api, "put", routes.cartItem(products.main.id), previous).send({ quantity: 4 }).expect(200);
  const expected = [cartLine(products.main, 4), cartLine(products.second, 2)];
  expect(local.disk().carts[customer.id]).toEqual(expected);

  // Logout is client-side: discard the previous credential and perform a new login.
  clock.mockReturnValue(issued + 1_000);
  const current = await token(local.api);
  expect(current).not.toBe(previous);
  expect(selectLines((await cart(current)).items)).toEqual(expected);
});

test("CP-023: Cotizar pedido sin cupón — quotes all three cart lines without a coupon, applies 19% VAT and leaves the cart unchanged", async () => {
  const session = await token(local.api);
  await add(session, products.main, 1);
  await add(session, products.second, 2);
  await add(session, products.third, 2);
  const before = await cart(session);
  const persistedCart = local.disk().carts[customer.id];

  const quote = (await authorized(local.api, "post", routes.quote, session).send({}).expect(200)).body;
  expect(quote).toMatchObject({ subtotal: 29600, discount: 0, couponApplied: null, tax: 5624 });
  // This route does not take a destination. It proves shipping inclusion, not the regional fee.
  expect(Number.isSafeInteger(quote.shipping)).toBe(true);
  expect(quote.shipping).toBeGreaterThanOrEqual(0);
  expect(quote.total).toBe(35224 + quote.shipping);
  expect(await cart(session)).toEqual(before);
  expect(local.disk().carts[customer.id]).toEqual(persistedCart);
});

test("CP-030: Rechazar checkout si el stock disminuyó después de cotizar — lower stock after the quote rejects checkout without discounting other inventory or creating an order", async () => {
  const session = await token(local.api);
  await add(session, products.main, 1);
  await add(session, products.second, 2);
  await authorized(local.api, "post", routes.quote, session).send({}).expect(200);
  local.prepareProduct(products.second.id, { stock: 1 });
  expect((await local.api.get(routes.product(products.second.id)).expect(200)).body.stock).toBe(1);
  const before = local.disk();

  await authorized(local.api, "post", routes.checkout, session).send({}).expect(409);
  const orders = await authorized(local.api, "get", routes.orders, session).expect(200);
  const firstStock = await local.api.get(routes.product(products.main.id)).expect(200);
  const secondStock = await local.api.get(routes.product(products.second.id)).expect(200);

  expect(orders.body).toEqual([]);
  expect(firstStock.body.stock).toBe(products.main.stock);
  expect(secondStock.body.stock).toBe(1);
  expect(local.disk()).toEqual(before);
});

test("CP-058: Mostrar precios vigentes y recalcular checkout — an updated catalogue price is shown in the saved cart and used for quote and purchase", async () => {
  const session = await token(local.api);
  await add(session, products.main, 2);
  local.prepareProduct(products.main.id, { price: updatedProduct.price });
  const current = await cart(session);
  expect(current.items).toEqual([
    expect.objectContaining({ productId: products.main.id, quantity: 2, product: expect.objectContaining({ price: 18100 }), lineTotal: 36200 }),
  ]);

  const quote = (await authorized(local.api, "post", routes.quote, session).send({}).expect(200)).body;
  expect(quote).toMatchObject({ subtotal: 36200, tax: 6878 });

  // A second change after the quote distinguishes a new calculation from replaying that quote.
  local.prepareProduct(products.main.id, { price: 19200 });
  const purchase = (await authorized(local.api, "post", routes.checkout, session).send({}).expect(201)).body;
  expect(purchase).toMatchObject({
    status: "pagado", subtotal: 38400, tax: 7296,
    items: [expect.objectContaining({ productId: products.main.id, unitPrice: 19200, quantity: 2 })],
  });
  expect(purchase.total).toBe(45696 + purchase.shipping);
  expect(purchase.total).not.toBe(quote.total);
});
