const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { groups, expectedCases, assertSelection } = require("./migration-cases.cjs");

function load(filename) {
  return JSON.parse(fs.readFileSync(filename, "utf8").replace(/^\uFEFF/, ""));
}

function compare(jest, karate) {
  assert.ok(jest.backendCommit && jest.backendCommit === karate.backendCommit, "Backend commits differ");
  assert.ok([0, 1].includes(jest.exitCode) && jest.pending === 0, "Incomplete Jest baseline");
  assert.ok(karate.process?.version === "1.5.2" && karate.cleaned && !karate.blocked && karate.notRun === 0,
    "Incomplete or unverified Karate run");
  assert.equal(karate.fixtures?.created, karate.cases.length, "Karate fixture creation count differs");
  assert.equal(karate.fixtures?.closed, karate.cases.length, "Karate fixture cleanup count differs");
  assertSelection(karate.cases, expectedCases());
  assert.equal(jest.suites.length, groups.length, "Unexpected number of Jest suites");
  const target = new Map(karate.cases.map((record) => [record.key, record]));
  return groups.map(({ level, legacy, archive, file, keys }) => {
    const suite = jest.suites.find((entry) => entry.path === legacy);
    assert.equal(suite?.assertions.length, keys.length, "Unexpected number of baseline variants in " + legacy);
    const variants = keys.map((key, index) => {
      const { ids, status, line, failure } = target.get(key);
      const { name, status: baselineStatus } = suite.assertions[index];
      assert.deepEqual([...new Set(name.match(/\bCP-\d{3}\b/g))].sort(), ids, "Different case IDs for " + key);
      const verified = ["passed", "failed"].includes(baselineStatus) && baselineStatus === status &&
        (!failure || ["match", "status", "assert"].includes(failure.kind));
      return { key, ids, jest: { name, status: baselineStatus }, karate: { status, line, ...(failure && { failure }) }, verified };
    });
    return { level, legacy, archive, file, variants, verified: variants.every((entry) => entry.verified) };
  });
}

try {
  const [baseline, candidate, output, ...extra] = process.argv.slice(2);
  if (!baseline || !candidate || !output || extra.length) {
    throw new Error("Usage: node tests/entrega-v137/compare.cjs <jest.json> <karate.json> <new-parity.json>");
  }
  const jest = load(baseline);
  const karate = load(candidate);
  const batches = compare(jest, karate);
  const variants = batches.flatMap((batch) => batch.variants);
  const matched = variants.filter((entry) => entry.verified).length;
  const evidence = {
    backendCommit: karate.backendCommit,
    karateSourceSha256: karate.sourceSha256,
    inputs: { jest: path.basename(baseline), karate: path.basename(candidate) },
    variants: variants.length,
    matched,
    unmatched: variants.length - matched,
    batches,
  };
  fs.writeFileSync(output, JSON.stringify(evidence, null, 2) + "\n", { flag: "wx" });
  console.log("Result parity: " + matched + "/" + variants.length + " variants; " +
    batches.filter((batch) => batch.verified).length + "/" + batches.length + " batches");
  process.exitCode = matched === variants.length ? 0 : 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
