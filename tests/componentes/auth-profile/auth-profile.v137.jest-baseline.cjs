jest.mock("../../../src/db", () => ({ getState: jest.fn(), persist: jest.fn() }));

const db = require("../../../src/db");
const {
  routes, customer, registrant, products, syntheticState, loadApp, loopback, token, authorized,
} = require("../../helpers/v137");

let local;
let state;

beforeAll(async () => {
  local = await loopback(loadApp(() => require("../../../src/app")));
});

beforeEach(() => {
  state = syntheticState();
  db.getState.mockReset().mockReturnValue(state);
  db.persist.mockClear();
});

afterAll(async () => { await local?.close(); });

async function assertRegistration(overrides, expectedStatus) {
  const initialCount = state.users.length;
  const body = { ...registrant, ...overrides };
  const response = await local.api.post(routes.register).send(body);
  const accepted = expectedStatus === 201;
  // Check both the response and the side effect, even when the response regresses.
  expect({
    status: response.status,
    accountsAdded: state.users.length - initialCount,
    writes: db.persist.mock.calls.length,
  }).toEqual({ status: expectedStatus, accountsAdded: Number(accepted), writes: Number(accepted) });
  if (accepted) {
    expect(response.body.user).toMatchObject({ email: body.email, name: body.name, role: "customer" });
  }
}

test.each([[1, 400], [2, 201], [50, 201], [51, 400]])(
  "CP-002: Validar longitud del nombre — enforces the registration name length at %i characters", async (length, status) => {
    await assertRegistration({ name: "N".repeat(length) }, status);
  },
);

test("CP-003: Rechazar correo duplicado sin distinguir mayúsculas — rejects a differently cased duplicate without creating an account", async () => {
  await assertRegistration({ email: customer.email.toUpperCase() }, 409);
});

test.each(["correo", "correo@", "@example.test", "correo example.test"])(
  "CP-004: Validar formato del correo electrónico — rejects an invalid registration email (%s) without creating an account", async (email) => {
    await assertRegistration({ email }, 400);
  },
);

test.each([
  ["CP-005: Validar longitud mínima de contraseña en registro", "5 characters", "Ab12!", 400],
  ["CP-005: Validar longitud mínima de contraseña en registro", "6 characters", "Ab123!", 201],
  ["CP-064: Validar longitud máxima de contraseña", "11 characters", "Ab12345678!", 201],
  ["CP-064: Validar longitud máxima de contraseña", "12 characters", "Ab123456789!", 201],
  ["CP-064: Validar longitud máxima de contraseña", "13 characters", "Ab1234567890!", 400],
  ["CP-065: Validar composición obligatoria de contraseña", "without letters", "123456!", 400],
  ["CP-065: Validar composición obligatoria de contraseña", "without digits", "Abcdef!", 400],
  ["CP-065: Validar composición obligatoria de contraseña", "without a special character", "Abc1234", 400],
  ["CP-065: Validar composición obligatoria de contraseña", "all character classes present", "Ab1234!", 201],
])("%s — applies the registration password policy: %s", async (_id, _case, password, status) => {
  await assertRegistration({ password }, status);
});

test("CP-007: Rechazar credenciales incorrectas sin revelar existencia del correo — returns the same generic 401 for both synthetic invalid credential classes", async () => {
  const password = "Incorrect42!";
  const wrongPassword = await local.api.post(routes.login).send({ email: customer.email, password });
  const unknownEmail = await local.api.post(routes.login).send({ email: registrant.email, password });

  expect(wrongPassword.status).toBe(401);
  expect(unknownEmail.status).toBe(401);
  expect(wrongPassword.body).toEqual({ error: expect.stringMatching(/\S/) });
  expect(unknownEmail.body).toEqual(wrongPassword.body);
});

test.each([
  ["CP-053: Rechazar nueva contraseña igual a la actual", "same password", customer.password, false],
  ["CP-054: Validar longitud y composición de nueva contraseña", "5 characters", "Ab12!", false],
  ["CP-054: Validar longitud y composición de nueva contraseña", "6 characters", "Ab123!", true],
  ["CP-054: Validar longitud y composición de nueva contraseña", "12 characters", "Ab123456789!", true],
  ["CP-054: Validar longitud y composición de nueva contraseña", "13 characters", "Ab1234567890!", false],
  ["CP-054: Validar longitud y composición de nueva contraseña", "without letters", "123456!", false],
  ["CP-054: Validar longitud y composición de nueva contraseña", "without digits", "Abcdef!", false],
  ["CP-054: Validar longitud y composición de nueva contraseña", "without a special character", "Abc1234", false],
])("%s — applies the change-password policy and preserves credentials on rejection: %s", async (_id, _case, newPassword, allowed) => {
  const session = await token(local.api);
  const storedHash = state.users.find(({ id }) => id === customer.id).password;
  const response = await authorized(local.api, "put", routes.password, session)
    .send({ currentPassword: customer.password, newPassword });
  const account = state.users.find(({ id }) => id === customer.id);
  expect({
    policyStatus: allowed ? response.status === 200 : response.status >= 400 && response.status < 500,
    hashChanged: account.password !== storedHash,
    writes: db.persist.mock.calls.length,
  }).toEqual({ policyStatus: true, hashChanged: allowed, writes: Number(allowed) });
  await token(local.api, allowed ? { ...customer, password: newPassword } : customer);
});

test("CP-060: Mostrar mensaje seguro ante error HTTP 500 — maps an isolated dependency error to a generic JSON 500", async () => {
  const syntheticDetails = "mock dependency exception (synthetic password and token markers)";
  db.getState.mockImplementationOnce(() => { throw new Error(syntheticDetails); });
  const logger = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    const response = await local.api.get(routes.product(products.main.id));
    expect(response.status).toBe(500);
    expect(response.headers["content-type"]).toMatch(/application\/json/);
    expect(response.body).toEqual({ error: "Error interno del servidor" });
    expect(response.text).not.toContain(syntheticDetails);
  } finally {
    logger.mockRestore();
  }
});
