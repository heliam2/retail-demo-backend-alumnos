const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const reporting = fs.existsSync(path.join(__dirname, "native-report.cjs")) ? require("./native-report.cjs") : {};
const feature = "tests.entrega-v137.integracion.shipping.html";
const cases = [{ key: "CP-068.valparaiso", file: "tests/entrega-v137/integracion/shipping.feature", status: "failed" }];
const sentinels = ["Private<&\"Secret!", "customer-native@example.test", "Fixture Avenue 42"];

function sandbox(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qa-native-test-"));
  try { return fn(root); } finally { fs.rmSync(root, { recursive: true }); }
}

function fixture(root, diagnostic = "") {
  const raw = path.join(root, "raw");
  fs.mkdirSync(raw);
  const head = '<!DOCTYPE html><html><head><title>Karate</title><link href="res/karate-report.css" rel="stylesheet"/></head><body>';
  const nav = '<div id="nav-pass">0</div><div id="nav-fail">1</div>';
  const summary = '<table class="features-table"><tbody><tr class="failed"><td><a href="' + feature + '">tests/entrega-v137/integracion/shipping.feature</a></td><td>Shipping</td><td class="num">0</td><td class="num">1</td><td class="num">1</td><td class="num">1</td></tr></tbody></table>';
  fs.writeFileSync(path.join(raw, "karate-summary.html"), head + nav + summary + '</body></html>');
  fs.writeFileSync(path.join(raw, feature), head + nav + '<div class="scenario"><div class="scenario-heading" id="[1:8]"><span class="scenario-name">CP-068.valparaiso - quote</span><div class="scenario-time failed">1</div></div><div class="step-cell failed">match response.cost == 0</div><div class="preformatted">$.cost | not equal (NUMBER:NUMBER)\n4990\n0\n' + diagnostic + '</div></div></body></html>');
  for (const name of ["karate-tags.html", "karate-timeline.html"]) fs.writeFileSync(path.join(raw, name), head + '<a href="karate-summary.html">Summary</a></body></html>');
  fs.mkdirSync(path.join(raw, "res"));
  fs.writeFileSync(path.join(raw, "res/karate-report.css"), ".failed { color: red }");
  fs.writeFileSync(path.join(raw, "report.json"), JSON.stringify({ password: sentinels[0] }));
  fs.writeFileSync(path.join(raw, "feature.karate-json.txt"), "RAW PRIVATE");
  return raw;
}

test("native Karate HTML and cucumber JSON are enabled together; verbosity remains protected", () => {
  const source = fs.readFileSync(path.join(__dirname, "run.cjs"), "utf8");
  assert.match(source, /"html,cucumber:json"/);
  assert.doesNotMatch(source, /"~html,cucumber:json"/);
  assert.match(source, /KARATE_TELEMETRY\s*=\s*"false"/);
  const config = fs.readFileSync(path.join(__dirname, "karate-config.js"), "utf8");
  assert.match(config, /printEnabled', false/);
  assert.match(config, /showLog: false, showAllSteps: true/);
});

test("fresh compact native report folders never overwrite earlier outputs, including --report compatibility", () => sandbox((root) => {
  const first = reporting.nativePathFor(root), second = reporting.nativePathFor(root);
  assert.notEqual(first, second);
  assert.equal(path.dirname(first), path.join(root, "target"));
  assert.ok(path.basename(first).length < 32);
  const raw = fixture(root);
  const result = reporting.publishNative({ raw, destination: first, cases, sensitive: sentinels });
  assert.equal(result.status, "usable");
  assert.equal(result.summary, path.join(first, "karate-summary.html"));
  assert.throws(() => reporting.publishNative({ raw, destination: first, cases, sensitive: [] }), /exist/i);
  const { parseArgs } = require("./harness.cjs");
  assert.equal(parseArgs(["--report", path.join(root, "compat.json")]).reportPath, path.join(root, "compat.json"));
}));

test("HTML errors, step text, embedded JS/JSON and mixed encodings mask secrets without hiding assertions", () => sandbox((root) => {
  const escaped = sentinels[0].replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
  const unicode = [...sentinels[0]].map((c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")).join("");
  const mixed = [...sentinels[1]].map((c, i) => i % 2 ? "&#" + c.charCodeAt(0) + ";" : c).join("");
  const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOjEwMX0.signature123456789";
  const raw = fixture(root, [escaped, unicode, mixed, sentinels[2], jwt,
    'password: &quot;PRIVATE_PASSWORD&quot;', 'Authorization: Bearer PRIVATE_BEARER',
    'Cookie: session=PRIVATE_COOKIE', 'RUT: 12.345.678-5',
    '<script type="application/json">{"password":"JSON_PRIVATE_PASSWORD"}</script>'].join("\n"));
  const destination = reporting.nativePathFor(root);
  const result = reporting.publishNative({ raw, destination, cases, sensitive: sentinels });
  assert.equal(result.security.checked, true);
  const html = fs.readFileSync(path.join(destination, feature), "utf8");
  for (const value of [...sentinels, jwt, "PRIVATE_PASSWORD", "PRIVATE_BEARER", "PRIVATE_COOKIE", "JSON_PRIVATE_PASSWORD", "12.345.678-5"]) assert.ok(!reporting.decodeForScan(html).includes(value));
  assert.match(html, /4990\n0/);
  assert.match(html, /match response.cost == 0/);
  assert.match(html, /scenario-time failed/);
  assert.match(html, /Content-Security-Policy/);
  assert.equal(fs.existsSync(path.join(destination, "report.json")), false);
  assert.equal(fs.existsSync(path.join(destination, "feature.karate-json.txt")), false);
}));

test("native feature/summary counts and case anchors must match actual JSON, preserving failed outcomes", () => sandbox((root) => {
  const raw = fixture(root);
  const good = reporting.publishNative({ raw, destination: reporting.nativePathFor(root), cases, sensitive: [] });
  assert.deepEqual(good.counts, { scenarios: 1, passed: 0, failed: 1 });
  assert.equal(good.cases[0].key, cases[0].key);
  assert.match(good.cases[0].href, /shipping\.html#%5B1%3A8%5D$/);
  const destination = reporting.nativePathFor(root);
  assert.throws(() => reporting.publishNative({ raw, destination, cases: [{ ...cases[0], status: "passed" }], sensitive: [] }), /count|outcome/i);
  assert.equal(fs.existsSync(destination), false);
}));

test("native visible ternary property expressions must not become password literals or mask case keys", () => sandbox((root) => {
  const raw = fixture(root, "* def newPassword = 'same' === 'same' ? f.customer.password : 'same'");
  const filename = path.join(raw, feature);
  fs.writeFileSync(filename, fs.readFileSync(filename, "utf8").replace("CP-068.valparaiso - quote", "CP-053.same-password - quote"));
  const selected = [{ ...cases[0], key: "CP-053.same-password" }];
  const result = reporting.publishNative({ raw, destination: reporting.nativePathFor(root), cases: selected, sensitive: reporting.fixtureSensitive() });
  assert.equal(result.cases[0].key, "CP-053.same-password");
  assert.match(fs.readFileSync(result.summary.replace("karate-summary.html", feature), "utf8"), /f\.customer\.password : 'same'/);
}));

test("literal credentials including dotted assignments still redact, while typed mismatch context stays safe", () => sandbox((root) => {
  const input = 'newPassword = "CHANGED_PRIVATE"\nwrongPassword = "WRONG_PRIVATE"\nf.customer.password = "DOTTED_PRIVATE"\n{"password":"JSON_PRIVATE"}\nf.customer.password : "same"';
  const output = reporting.sanitizeText(input);
  for (const value of ["CHANGED_PRIVATE", "WRONG_PRIVATE", "DOTTED_PRIVATE", "JSON_PRIVATE"]) assert.equal(output.includes(value), false);
  assert.match(output, /f\.customer\.password : "same"/);
  const raw = fixture(root);
  assert.throws(() => reporting.publishNative({ raw, destination: reporting.nativePathFor(root), cases: [{ ...cases[0], key: "CP-999.missing" }], sensitive: [] }),
    (error) => error.message === "Native scenario name mismatch [key=CP-999.missing;matches=0]");
}));

test("fail closed on unknown assets, symlinks, active remote scripts and encoded residuals; no partial publication", () => sandbox((root) => {
  const raw = fixture(root);
  const destination = reporting.nativePathFor(root);
  fs.appendFileSync(path.join(raw, feature), '<script src="https://example.test/leak.js"></script>');
  assert.throws(() => reporting.publishNative({ raw, destination, cases, sensitive: [] }), /remote|active|script|link/i);
  assert.equal(fs.existsSync(destination), false);
  fs.writeFileSync(path.join(raw, feature), fs.readFileSync(path.join(raw, feature), "utf8").replace(/<script src="https:[\s\S]*$/, ""));
  fs.writeFileSync(path.join(raw, "res/unrecognized.js"), "alert('private')");
  assert.throws(() => reporting.publishNative({ raw, destination, cases, sensitive: [] }), /asset|allowlist/i);
  assert.equal(fs.existsSync(destination), false);
  fs.unlinkSync(path.join(raw, "res/unrecognized.js"));
  fs.symlinkSync(raw, path.join(raw, "res/escape"), "junction");
  assert.throws(() => reporting.publishNative({ raw, destination, cases, sensitive: [] }), /symbolic|symlink|asset/i);
  assert.equal(fs.existsSync(destination), false);
  fs.unlinkSync(path.join(raw, "res/escape"));
  assert.throws(() => reporting.assertSanitized('password="unmasked-canary"', []), /sensitive|redact/i);
  assert.throws(() => reporting.assertSanitized('\\u0050rivate&amp;lt;&amp;amp;\\u0022Secret!', [sentinels[0]]), /sensitive|redact/i);
}));

test("ledger inventories readable native artifacts with SHA, bytes and local custody without raw reports", () => sandbox((root) => {
  const raw = fixture(root);
  const destination = reporting.nativePathFor(root);
  const result = reporting.publishNative({ raw, destination, cases, sensitive: sentinels });
  const ledger = reporting.artifactLedger(destination, "native-html");
  assert.equal(ledger.length, result.files);
  for (const entry of ledger) {
    const data = fs.readFileSync(entry.path);
    assert.equal(entry.bytes, data.length);
    assert.equal(entry.sha256, crypto.createHash("sha256").update(data).digest("hex"));
    assert.equal(entry.custody, "local filesystem; operator controls distribution; not uploaded by runner");
    assert.doesNotMatch(entry.path, /\.json$|\.txt$/);
  }
}));

test("actual generated fixture secrets reach only the in-memory report observer and cleanup stays owned", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qa-native-test-"));
  const values = new Set();
  const { startController } = require("./fixtures.cjs");
  const controller = await startController(root, path.resolve(__dirname, "../.."), "b".repeat(64), (v) => values.add(v));
  try {
    const response = await fetch(controller.url + "/fixture", { method: "POST", headers: { "content-type": "application/json", "x-v137-fixture": controller.secret }, body: JSON.stringify({ action: "start", kind: "coupon-component" }) });
    assert.equal(response.status, 200);
    const metadata = await response.json();
    assert.deepEqual(metadata.customer, require("../helpers/v137-data").customer, "observer must not change fixture metadata");
    const snapshot = await fetch(controller.url + "/fixture", { method: "POST", headers: { "content-type": "application/json", "x-v137-fixture": controller.secret }, body: JSON.stringify({ action: "snapshot" }) });
    assert.deepEqual(await snapshot.json(), { cartReads: [] }, "observer must not mutate fixture state or call repositories");
    assert.ok(values.has(metadata.setupToken), "generated setup JWT must be scanned by exact value");
    assert.ok([...values].some((v) => /^[a-f\d-]{36}$/.test(v)), "actual generated signing secret must be scanned");
    assert.ok([...values].some((v) => /^\$2/.test(v)), "actual hash must be scanned");
  } finally {
    await controller.close();
    assert.deepEqual(controller.counts(), { created: 1, closed: 1 });
    assert.deepEqual(fs.readdirSync(root), []);
    fs.rmdirSync(root);
  }
});

test("cleanup failures retain owned raw trees until resource shutdown is verified", async () => {
  const { cleanupOwnedRun } = require("./harness.cjs");
  const temp = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(temp, "qa-native-cleanup-"));
  fs.writeFileSync(path.join(root, "raw-secret.json"), "PRIVATE_RAW_SENTINEL");
  const run = {};
  await cleanupOwnedRun(run, { close: async () => { throw new Error("close failure"); }, counts: () => ({ created: 1, closed: 0 }) }, root, temp, "qa-native-cleanup-");
  assert.equal(run.cleaned, false);
  assert.match(run.blocked, /cleanup|close/i);
  assert.deepEqual(run.fixtures, { created: 1, closed: 0 });
  assert.equal(fs.existsSync(root), true);
  fs.rmSync(root, { recursive: true }); // Synthetic test tree has no child resources.
  const unrelated = fs.mkdtempSync(path.join(temp, "qa-unrelated-"));
  try {
    const bad = {};
    await cleanupOwnedRun(bad, { close: async () => {}, counts: () => ({}) }, unrelated, temp, "qa-native-cleanup-");
    assert.equal(bad.cleaned, false);
    assert.match(bad.blocked, /unsafe/i);
    assert.equal(fs.existsSync(unrelated), true);
  } finally { fs.rmdirSync(unrelated); }
});
