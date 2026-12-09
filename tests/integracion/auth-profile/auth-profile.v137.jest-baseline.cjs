const jwt = require("jsonwebtoken");
const {
  routes, customer, updatedProfile, syntheticState, isolatedApi, token, authorized,
} = require("../../helpers/v137");

const loginTime = Date.UTC(2026, 0, 3, 9);
const twoHours = 2 * 60 * 60;
let local;

beforeEach(async () => {
  local = undefined;
  local = await isolatedApi(syntheticState());
});
afterEach(async () => {
  jest.restoreAllMocks();
  await local?.close();
});

test("CP-006: Autenticación exitosa de cliente — issues a two-hour JWT at the actual login and authenticates the customer", async () => {
  jest.spyOn(Date, "now").mockReturnValue(loginTime);
  const session = await token(local.api);
  const profile = await authorized(local.api, "get", routes.profile, session).expect(200);

  expect(jwt.decode(session)).toMatchObject({
    id: customer.id, role: "customer", iat: loginTime / 1000, exp: loginTime / 1000 + twoHours,
  });
  expect(profile.body).toMatchObject({ id: customer.id, email: customer.email, role: "customer" });
});

test("CP-049: Actualizar datos personales válidos — applies and persists the valid name, phone and birth date in the profile", async () => {
  const session = await token(local.api);
  const expected = { id: customer.id, email: customer.email, role: "customer", ...updatedProfile };
  await authorized(local.api, "put", routes.profile, session).send(updatedProfile).expect(200);
  const profile = await authorized(local.api, "get", routes.profile, session).expect(200);

  expect(profile.body).toMatchObject(expected);
  expect(local.disk().users.find(({ id }) => id === customer.id)).toMatchObject(expected);
});

test("CP-052: Cambiar contraseña por una nueva válida y distinta — changes the password and makes only the distinct new password valid", async () => {
  const session = await token(local.api);
  const newPassword = "Changed20!";
  await authorized(local.api, "put", routes.password, session)
    .send({ currentPassword: customer.password, newPassword }).expect(200, { ok: true });
  const newSession = await token(local.api, { ...customer, password: newPassword });
  const profile = await authorized(local.api, "get", routes.profile, newSession).expect(200);
  await local.api.post(routes.login).send({ email: customer.email, password: customer.password }).expect(401);

  expect(profile.body.id).toBe(customer.id);
});

test("CP-067: Calcular vencimiento desde el inicio y no desde la actividad — expires at the original login deadline despite successful customer activity", async () => {
  const clock = jest.spyOn(Date, "now").mockReturnValue(loginTime);
  const session = await token(local.api);

  // Valid activity before the deadline, then the same legitimate session at the boundary.
  clock.mockReturnValue(loginTime + (twoHours - 1) * 1000);
  const activity = await authorized(local.api, "get", routes.profile, session).expect(200);
  expect(activity.body.id).toBe(customer.id);

  clock.mockReturnValue(loginTime + twoHours * 1000);
  await authorized(local.api, "get", routes.profile, session).expect(401);
});
