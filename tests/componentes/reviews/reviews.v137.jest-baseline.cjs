jest.mock("../../../src/db", () => ({ getState: jest.fn(), persist: jest.fn() }));

const db = require("../../../src/db");
const { routes, customer, products, syntheticState, loadApp, loopback, token, authorized } = require("../../helpers/v137");

let local;
let state;
let session;
const productId = products.main.id;

beforeAll(async () => { local = await loopback(loadApp(() => require("../../../src/app"))); });
beforeEach(async () => {
  state = syntheticState();
  state.orders = [{
    id: state.nextIds.order++, userId: customer.id, status: "pagado",
    items: [{ productId, name: products.main.name, unitPrice: products.main.price, quantity: 1 }],
  }];
  db.getState.mockReturnValue(state);
  db.persist.mockClear();
  session = await token(local.api);
});
afterAll(async () => { await local?.close(); });

test("CP-040: Visualizar reseñas y promedio de producto — lists only the requested product's reviews and averages all of them", async () => {
  state.reviews = [
    { id: 21, productId, userId: customer.id, rating: 2, comment: "Synthetic first review" },
    { id: 31, productId: products.second.id, userId: customer.id, rating: 1, comment: "Synthetic other product review" },
    { id: 22, productId, userId: 103, rating: 5, comment: "Synthetic second review" },
  ];

  const { body } = await local.api.get(routes.productReviews(productId)).expect(200);

  expect({
    ids: body.reviews.map(({ id }) => id).sort((a, b) => a - b),
    count: body.count,
    average: body.average,
  }).toEqual({ ids: [21, 22], count: 2, average: 3.5 });
});

test.each([
  ["CP-042: Rechazar calificación inferior al mínimo", 0, "Synthetic comment", false],
  ["CP-043: Rechazar calificación superior al máximo", 6, "Synthetic comment", false],
  ["CP-073: Validar límite máximo de 500 caracteres", 4, "x".repeat(499), true],
  ["CP-073: Validar límite máximo de 500 caracteres", 4, "x".repeat(500), true],
  ["CP-073: Validar límite máximo de 500 caracteres", 4, "x".repeat(501), false],
])("%s — applies rating/comment bounds without storing rejected reviews (%#)", async (_id, rating, comment, accepted) => {
  const response = await authorized(local.api, "post", routes.reviews, session).send({ productId, rating, comment });
  const listed = (await local.api.get(routes.productReviews(productId)).expect(200)).body;

  expect({
    policyStatus: accepted ? response.status === 201 : response.status >= 400 && response.status < 500,
    count: listed.count,
    writes: db.persist.mock.calls.length,
  }).toEqual({ policyStatus: true, count: Number(accepted), writes: Number(accepted) });
  if (accepted) {
    expect(listed.reviews).toEqual([expect.objectContaining({
      id: response.body.id, userId: customer.id, rating, comment,
    })]);
  } else {
    expect(listed.reviews).toEqual([]);
  }
});
