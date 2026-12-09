const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");
const { nativePathFor, publishNative, assertSanitized } = require("./native-report.cjs");

test("cached offline Karate native rendering preserves keys, failures, skipped steps and outline anchors without HTTP", () => {
  const temp = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(temp, "qa-native-control-"));
  const canary = "NativeControlCanary!2026";
  try {
    fs.writeFileSync(path.join(root, "karate-config.js"), "function fn(){karate.configure('report',{showLog:false,showAllSteps:true});karate.configure('printEnabled',false);return {};}");
    // Deliberately fixture-free: no URL, HTTP method, read, call, exec or backend.
    fs.writeFileSync(path.join(root, "control.feature"), [
      "Feature: Native reporting control only",
      "Scenario: CP-901.pass - Control",
      "* def password = '" + canary + "'",
      "* match 200 == 200",
      "Scenario: CP-053.same-password - Control expression",
      "* def f = { customer: { password: '" + canary + "' } }",
      "* def newPassword = 'same' === 'same' ? f.customer.password : 'same'",
      "* match newPassword == f.customer.password",
      "Scenario: CP-902.fail - Intentional reporting control failure",
      "* match 4990 == 0",
      "* match 200 == 200",
      "Scenario Outline: <variant> - Control outline",
      "* match <actual> == 200",
      "Examples:", "| variant | actual |", "| CP-903.outline | 200 |", "",
    ].join("\n"));
    const raw = path.join(root, "reports");
    const env = { ...process.env, KARATE_TELEMETRY: "false", NO_PROXY: "127.0.0.1,localhost" };
    for (const key of Object.keys(env)) if (/^(BASE_URL|HTTP_PROXY|HTTPS_PROXY|ALL_PROXY|JAVA_TOOL_OPTIONS|JDK_JAVA_OPTIONS|_JAVA_OPTIONS|JBANG_JAVA_OPTIONS|KARATE_META)$/i.test(key)) delete env[key];
    const args = ["run", "--offline", "-Djava.net.useSystemProxies=false", "io.karatelabs:karate-core:1.5.2:all",
      "-T", "1", "-g", root, "-o", root, "-r", raw, "-f", "html,cucumber:json", "control.feature"];
    const settings = { cwd: root, env, encoding: "utf8", windowsHide: true };
    let child;
    if (process.platform === "win32") {
      const found = spawnSync("where.exe", ["jbang.cmd"], settings);
      const executable = found.stdout.trim().split(/\r?\n/)[0];
      assert.ok(executable, "installed JBang is required; no installation attempted");
      const command = [executable, ...args].map((arg) => {
        assert.equal(/["%!&|<>^\r\n]/.test(arg), false, "unsupported local runner path");
        return '"' + arg + '"';
      }).join(" ");
      child = spawnSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", '"' + command + '"'], { ...settings, windowsVerbatimArguments: true });
    } else child = spawnSync("jbang", args, settings);
    // Never expose raw child stdout/stderr, even when an assertion fails.
    assert.equal(child.stdout.includes("Karate version: 1.5.2"), true, "cached Karate 1.5.2 must execute");
    assert.equal(child.status, 1, "the intentional assertion failure must remain red");
    const features = JSON.parse(fs.readFileSync(path.join(raw, "control.json")));
    const cases = features.flatMap((f) => f.elements).filter((s) => s.type === "scenario").map((s) => ({
      key: s.name.match(/^CP-\d{3}\.[a-z0-9-]+/)[0], file: "control.feature",
      status: s.steps.some((step) => step.result.status === "failed") ? "failed" : "passed",
    }));
    assert.equal(cases.length, 4);
    const destination = nativePathFor(root);
    const result = publishNative({ raw, destination, cases, sensitive: [canary] });
    assert.deepEqual(result.counts, { scenarios: 4, passed: 3, failed: 1 });
    const html = fs.readFileSync(path.join(destination, "control.html"), "utf8");
    assertSanitized(html, [canary]);
    assert.match(html, /CP-053\.same-password/);
    assert.match(html, /class="step-cell skipped"/);
    assert.match(html, /4990/);
    assert.ok(result.cases.find((c) => c.key === "CP-903.outline").href.includes("%5B4.1%3A"));
    const rejected = nativePathFor(root);
    assert.throws(() => publishNative({ raw, destination: rejected, cases: cases.map((c) => ({ ...c, status: "passed" })), sensitive: [canary] }), /count|outcome/);
    assert.equal(fs.existsSync(rejected), false);
  } finally {
    const resolved = fs.realpathSync(root);
    assert.equal(path.dirname(resolved), temp);
    assert.ok(path.basename(resolved).startsWith("qa-native-control-"));
    fs.rmSync(resolved, { recursive: true });
    assert.equal(fs.existsSync(root), false);
  }
});
