const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { parseArgs, reportPathFor, readCases, selectionTags, finishRun, writeReport } = require("./harness.cjs");
const { expectedCases, deliveryCases, assertSelection } = require("./migration-cases.cjs");

const project = path.resolve(__dirname, "../..");

test("plain command chooses a fresh local JSON path without creating an empty report", () => {
  const first = reportPathFor(project);
  const second = reportPathFor(project);
  assert.equal(path.dirname(first), path.join(project, "target"));
  assert.match(path.basename(first), /^karate-oficial-[\w-]+\.json$/);
  assert.notEqual(first, second);
  assert.equal(fs.existsSync(first), false);
});

test("optional report preserves no-overwrite and strict argument validation", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qa-harness-test-"));
  try {
    const filename = path.join(directory, "new.json");
    assert.deepEqual(parseArgs(["CP-068", "--report", filename]), { selected: "CP-068", reportPath: filename });
    assert.equal(parseArgs(["TECH.address-update"]).selected, "TECH.address-update");
    writeReport(filename, { passed: 1 });
    assert.throws(() => parseArgs(["--report", filename]), /new JSON/);
    assert.throws(() => writeReport(filename, {}), /EEXIST/);
    for (const args of [["--report"], ["CP-068", "CP-069"], ["--report", "https://example.test/a.json"], ["--report", "\\\\server\\share\\new.json"]]) {
      assert.throws(() => parseArgs(args));
    }
  } finally { fs.rmSync(directory, { recursive: true }); }
});

test("active delivery is explicit, historical 67 variants remain unchanged, technical is not a CP", () => {
  assert.equal(expectedCases().length, 67);
  const active = deliveryCases();
  assert.equal(active.length, 73);
  assert.equal(active.filter((entry) => entry.level === "componentes").length, 45);
  assert.equal(active.filter((entry) => entry.level === "integracion").length, 28);
  assert.equal(deliveryCases("CP-045").length, 0);
  assert.equal(deliveryCases("CP-074").length, 0);
  assert.equal(expectedCases("CP-045").length, 1);
  assert.equal(deliveryCases("CP-068")[0].key, "CP-068.valparaiso");
  assert.equal(deliveryCases("CP-069")[0].key, "CP-069.temuco");
  assert.deepEqual(deliveryCases("TECH.address-update")[0].ids, []);
  assert.throws(() => assertSelection([], []), /zero|empty/i);
  assert.throws(() => assertSelection([], active), /expected number/);
});

test("each protected profile field has one active component case and no historical counterpart", () => {
  for (const [id, key] of [["CP-050", "CP-050.email-immutable"], ["CP-051", "CP-051.role-immutable"]]) {
    const selected = deliveryCases(parseArgs([id]).selected);
    assert.deepEqual(selected.map(({ key, ids, level }) => ({ key, ids, level })), [
      { key, ids: [id], level: "componentes" },
    ]);
    assert.deepEqual(expectedCases(id), []);
    assert.deepEqual(selectionTags(id), [`@${id}`, "~@CP-045", "~@CP-074"]);
  }
});

test("tag selection excludes out-of-scope cases instead of reporting them passed", () => {
  assert.deepEqual(selectionTags(), ["@oficial-v137", "~@CP-045", "~@CP-074"]);
  assert.deepEqual(selectionTags("CP-068"), ["@CP-068", "~@CP-045", "~@CP-074"]);
  assert.deepEqual(selectionTags("TECH.address-update"), ["@technical-addresses", "~@CP-045", "~@CP-074"]);
});

test("CP-072 selects one new component scenario, outside the historical migration", () => {
  const file = "tests/entrega-v137/componentes/reviews.feature";
  assert.deepEqual(deliveryCases(parseArgs(["CP-072"]).selected), [{
    key: "CP-072.no-prior-purchase", ids: ["CP-072"], file, level: "componentes",
    classification: "CP", source: file, sourceScenario: "CP-072", scenario: "CP-072.no-prior-purchase",
  }]);
  assert.deepEqual(expectedCases("CP-072"), []);
  assert.deepEqual(selectionTags("CP-072"), ["@CP-072", "~@CP-045", "~@CP-074"]);
});

test("CP-033 is one active integration scenario without rewriting historical migration parity", () => {
  const selected = deliveryCases("CP-033");
  assert.equal(selected.length, 1);
  assert.deepEqual(selected[0], {
    key: "CP-033.other-order", ids: ["CP-033"],
    file: "tests/entrega-v137/integracion/order-access.feature",
    level: "integracion", classification: "CP",
    source: "tests/entrega-v137/integracion/order-access.feature",
    sourceScenario: "CP-033.other-order", scenario: "CP-033.other-order",
  });
  assert.equal(expectedCases("CP-033").length, 0);
  assert.equal(expectedCases().length, 67);
  assert.deepEqual(selectionTags("CP-033"), ["@CP-033", "~@CP-045", "~@CP-074"]);
  const result = { key: selected[0].key, ids: selected[0].ids, file: selected[0].file };
  assert.doesNotThrow(() => assertSelection([result], selected));
  assert.throws(() => assertSelection([], selected), /expected number/);
  assert.throws(() => assertSelection([{ ...result, file: "wrong.feature" }], selected), /inventory/);
});

test("sanitized parser includes technical and shipping results but no raw credentials", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qa-harness-test-"));
  try {
    fs.writeFileSync(path.join(directory, "report.json"), JSON.stringify([{
      uri: "file:tests/entrega-v137/integracion/shipping.feature",
      elements: [{ name: "CP-068.valparaiso - destination quote", line: 8, tags: [{ name: "@CP-068" }], steps: [{
        name: "match response contains expected", line: 18, result: { status: "failed", duration: 1000000,
          error_message: "match failed: EQUALS\n$.cost | not equal (NUMBER:NUMBER)\n4990\n0\nAuthorization: Bearer SECRET_TOKEN\npassword=SECRET_PASSWORD" },
      }] }],
    }, {
      uri: "tests/entrega-v137/integracion/addresses.feature",
      elements: [{ name: "TECH.address-update - persists street", steps: [{ name: "match persisted == expected", result: { status: "passed", duration: 2000000 } }] }],
    }]));
    const records = readCases(directory);
    assert.equal(records.length, 2);
    assert.deepEqual(records[0].failure.fields, [{ field: "cost", actual: 4990, expected: 0 }]);
    assert.equal(records[0].durationMs, 1);
    assert.deepEqual(records[1].ids, []);
    assert.equal(records[1].status, "passed");
    assert.doesNotMatch(JSON.stringify(records), /SECRET|Authorization|password/i);
    fs.copyFileSync(path.join(directory, "report.json"), path.join(directory, "duplicate.json"));
    assert.throws(() => readCases(directory), /Duplicate/);
  } finally { fs.rmSync(directory, { recursive: true }); }
});

test("allowed-status mismatches retain only typed HTTP evidence, not raw order data", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qa-harness-test-"));
  try {
    fs.writeFileSync(path.join(directory, "report.json"), JSON.stringify([{
      uri: "tests/entrega-v137/integracion/order-access.feature",
      elements: [{ name: "CP-033.other-order - known synthetic order", line: 9,
        tags: [{ name: "@CP-033" }], steps: [{
          name: "match responseStatus == '#? _ == 403 || _ == 404'", line: 57,
          result: { status: "failed", duration: 1000000,
            error_message: "match failed: EQUALS\n$ | evaluated to 'false' (NUMBER:STRING)\n200\n'#? _ == 403 || _ == 404'\nBearer SECRET_TOKEN order SECRET_ORDER" },
        }] }],
    }]));
    const [record] = readCases(directory);
    assert.equal(record.status, "failed");
    assert.deepEqual(record.failure, { kind: "match", actualStatus: 200, expectedStatuses: [403, 404], line: 57 });
    assert.doesNotMatch(JSON.stringify(record), /SECRET|Bearer/);
  } finally { fs.rmSync(directory, { recursive: true }); }
});

test("CP-072 failure retains typed review state without retaining the raw diagnostic", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qa-harness-test-"));
  const file = path.join(directory, "report.json");
  const step = {
    name: "match actual == { status: '#? _ >= 400 && _ < 500 && _ != 401', listStatus: 200, reviewCount: 0, reviewsUnchanged: true, writes: 0 }",
    line: 102,
    result: { status: "failed", error_message: [
      "match failed: EQUALS",
      "  $ | not equal | match failed for name: 'status' (MAP:MAP)",
      '  {"status":201,"listStatus":200,"reviewCount":1,"reviewsUnchanged":false,"writes":1,"comment":"SECRET_REVIEW"}',
      "  Bearer SECRET_TOKEN",
    ].join("\n") },
  };
  const cucumber = [{ uri: "tests/entrega-v137/componentes/reviews.feature",
    elements: [{ name: "CP-072.no-prior-purchase - reject review", line: 67, steps: [step] }] }];
  try {
    fs.writeFileSync(file, JSON.stringify(cucumber));
    const [record] = readCases(directory);
    assert.deepEqual(record.failure, { kind: "match", actualStatus: 201,
      reviewState: { listStatus: 200, reviewCount: 1, reviewsUnchanged: false, writes: 1 }, line: 102 });
    assert.doesNotMatch(JSON.stringify(record), /SECRET|Bearer/);

    step.result.error_message = step.result.error_message.replace('"writes":1', '"writes":"SECRET_WRITE"');
    fs.writeFileSync(file, JSON.stringify(cucumber));
    assert.deepEqual(readCases(directory)[0].failure, { kind: "match", line: 102 });
  } finally {
    fs.rmSync(file, { force: true });
    fs.rmdirSync(directory);
  }
});

test("exit codes reject absent selections, lifecycle gaps and false-green child exits", () => {
  const valid = { cases: [{ status: "passed" }], fixtures: { created: 1, closed: 1 }, process: { code: 0 }, cleaned: true };
  assert.equal(finishRun(structuredClone(valid)), 0);
  assert.equal(finishRun({ ...valid, cases: [{ status: "failed", failure: { kind: "match" } }], process: { code: 1 } }), 1);
  for (const change of [
    { cases: [] }, { process: { code: 1 } }, { cleaned: false },
    { fixtures: { created: 1, closed: 0 } }, { cases: [{ status: "not-run" }] },
    { cases: [{ status: "failed", failure: { kind: "fixture" } }], process: { code: 1 } },
  ]) assert.equal(finishRun({ ...structuredClone(valid), ...change }), 2);
});
