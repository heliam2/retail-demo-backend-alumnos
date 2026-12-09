const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { randomBytes } = require("node:crypto");
const { startController } = require("./fixtures.cjs");

test("address preset persists only an owned synthetic address and cleans each independent scenario", async () => {
  const temp = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(temp, "qa-retail-fixture-test-"));
  const project = path.resolve(__dirname, "../..");
  const secret = randomBytes(32).toString("hex");
  const controller = await startController(root, project, secret);
  async function control(action, data = {}) {
    const response = await fetch(controller.url + "/fixture", {
      method: "POST", headers: { "content-type": "application/json", "x-v137-fixture": secret },
      body: JSON.stringify({ action, ...data }),
    });
    assert.equal(response.status, 200);
    return response.json();
  }
  try {
    const denied = await fetch(controller.url + "/fixture", { method: "POST" });
    assert.equal(denied.status, 404);
    const first = await control("start", { kind: "integration", preset: "address-edit" });
    assert.match(first.baseUrl, /^http:\/\/127\.0\.0\.1:\d+\/api$/);
    const login = await fetch(first.baseUrl + "/auth/login", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: first.customer.email, password: first.customer.password }),
    });
    assert.equal(login.status, 200);
    const token = (await login.json()).token;
    const update = await fetch(first.baseUrl + "/addresses/" + first.address.id, {
      method: "PUT", headers: { "content-type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ street: first.updatedStreet }),
    });
    assert.equal(update.status, 200);
    const expected = { ...first.address, street: first.updatedStreet };
    assert.deepEqual(await update.json(), expected);
    assert.deepEqual((await control("snapshot")).addresses[first.customer.id], [expected]);
    await control("close");
    assert.deepEqual(fs.readdirSync(root), []);
    const second = await control("start", { kind: "integration" });
    assert.notEqual(first.baseUrl, second.baseUrl);
    assert.deepEqual((await control("snapshot")).addresses, {});
    await control("close");
    assert.deepEqual(controller.counts(), { created: 2, closed: 2 });
    assert.deepEqual(fs.readdirSync(root), []);
  } finally {
    await controller.close();
    assert.equal(path.dirname(fs.realpathSync(root)), temp);
    fs.rmSync(root, { recursive: true });
  }
});
