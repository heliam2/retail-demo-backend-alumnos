const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const suite = "tests/entrega-v137";

function parseArgs(raw) {
  const args = [...raw];
  let selected, reportPath, scope;
  while (args.length) {
    const arg = args.shift();
    if (arg === '--scope' && !scope && args.shift() === 'candidatos-si') scope = 'candidatos-si';
    else if (arg === "--report" && args.length && !reportPath) {
      const value = args.shift();
      if (/^(?:\\\\|\/\/|[a-z]+:\/\/)/i.test(value)) throw new Error("Report must be a local file");
      reportPath = path.resolve(value);
      if (!reportPath.endsWith(".json") || fs.existsSync(reportPath) || !fs.statSync(path.dirname(reportPath)).isDirectory()) {
        throw new Error("Choose a new JSON report path in an existing local directory");
      }
    } else if ((/^CP-\d{3}$/.test(arg) || ['TECH.address-update', 'TECH.ui-smoke'].includes(arg)) && !selected) selected = arg;
    else throw new Error("Usage: npm run karate:oficial -- [CP-NNN|TECH.address-update] [--report <new.json>]");
  }
  return { selected, reportPath, ...(scope ? { scope } : {}) };
}

function reportPathFor(project) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  return path.join(project, "target", "karate-oficial-" + timestamp + "-" + randomUUID().slice(0, 8) + ".json");
}

function writeReport(filename, report) {
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  fs.writeFileSync(filename, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
}

function selectionTags(selected, scope) {
  const scoped = scope ? require('./campaign.cjs').campaign.karate.map(id => '@' + id).join(',') : null;
  return [selected === 'TECH.ui-smoke' ? '@technical-ui-smoke' : selected === "TECH.address-update" ? "@technical-addresses" : selected ? "@" + selected : scoped || "@oficial-v137",
    "~@CP-045", "~@CP-074"];
}

function reviewFailureDetails(key, name, info) {
  if (key !== "CP-072.no-prior-purchase" || !/^match actual == \{ status:.*reviewCount:.*reviewsUnchanged:.*writes:/.test(name)) return {};
  const actual = /^[ \t]*\$\s*\|[^\r\n]*\(MAP:MAP\)[ \t]*\r?\n[ \t]*(\{[^\r\n]{1,512}\})[ \t]*\r?$/m.exec(info);
  if (!actual) return {};
  // Project only the first (observed) match object onto the evidence allowlist.
  try {
    const { status, listStatus, reviewCount, reviewsUnchanged, writes } = JSON.parse(actual[1]);
    const isHttpStatus = (value) => Number.isInteger(value) && value >= 100 && value <= 599;
    const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
    if (!isHttpStatus(status) || !isHttpStatus(listStatus) || !isCount(reviewCount) ||
        !isCount(writes) || typeof reviewsUnchanged !== "boolean") return {};
    return { actualStatus: status, reviewState: { listStatus, reviewCount, reviewsUnchanged, writes } };
  } catch {
    return {};
  }
}

function failureSummary(step, key) {
  const info = String(step?.result?.error_message || "");
  const status = info.match(/status code was:\s*(\d+),\s*expected:\s*(\d+)/i);
  // Keep the actual number for a sourced alternative-status check, never its raw payload.
  const accepted = /^match responseStatus == ['"]#\?\s*_\s*==\s*(\d{3})\s*\|\|\s*_\s*==\s*(\d{3})['"]$/.exec(step?.name || "");
  const observed = accepted && /\$\s*\|[^\r\n]+\r?\n\s*(\d{3})\s*(?:\r?\n|$)/.exec(info);
  const fixture = /controller\.feature|Fixture action failed|did not provide a loopback|isolated local runner/i.test(info);
  const scope = /^(status|match|assert)\b/i.exec(step?.name || "");
  const fields = [];
  let mountState;
  if (key === 'TECH.ui-smoke' && /^match mountState\b/.test(step?.name || '')) {
    const found = /\(MAP:MAP\)\s*\r?\n\s*(\{[^\r\n]{1,512}\})/.exec(info);
    try {
      const value = found && JSON.parse(found[1]);
      if (value && ['missing','html','config-request','render-request','mounted','module-error'].includes(value.phase) &&
          [null,'TypeError','SyntaxError','ReferenceError','RangeError','Error','module-error'].includes(value.code) &&
          Number.isSafeInteger(value.rootChildren) && value.rootChildren >= 0 && typeof value.overlay === 'boolean') {
        mountState = { phase: value.phase, code: value.code, rootChildren: value.rootChildren, overlay: value.overlay };
      }
    } catch { /* Never retain raw browser diagnostics */ }
  }
  // Only typed business numbers are retained. Never copy raw diagnostic text.
  const numeric = /\$\.(subtotal|tax|cost|discount|total|shipping)\s*\|[^\r\n]+\r?\n\s*(-?\d+)\s*\r?\n\s*(-?\d+)/g;
  for (const m of info.matchAll(numeric)) fields.push({ field: m[1], actual: Number(m[2]), expected: Number(m[3]) });
  return {
    kind: fixture ? "fixture" : scope?.[1]?.toLowerCase() ||
      (/match failed:/i.test(info) ? "match" : status ? "status" : "step"),
    ...(status ? { actualStatus: Number(status[1]), expectedStatus: Number(status[2]) } : {}),
    ...(observed ? { actualStatus: Number(observed[1]), expectedStatuses: accepted.slice(1).map(Number) } : {}),
    ...(fields.length ? { fields } : {}),
    ...(mountState ? { mountState } : {}),
    ...reviewFailureDetails(key, step.name, info),
    ...(step.line ? { line: step.line } : {}),
  };
}

function readCases(directory) {
  if (!fs.existsSync(directory)) return [];
  const scenarios = [];
  for (const filename of fs.readdirSync(directory).filter((name) => name.endsWith(".json"))) {
    const features = JSON.parse(fs.readFileSync(path.join(directory, filename), "utf8"));
    if (!Array.isArray(features)) continue;
    for (const feature of features) {
      for (const scenario of feature.elements || []) {
        const key = scenario.name?.match(/\b(CP-\d{3}\.[a-z0-9-]+|TECH\.(?:address-update|ui-smoke))\b/)?.[1];
        if (!key) continue;
        const failed = (scenario.steps || []).find((step) => step.result?.status === "failed");
        const passed = !failed && Boolean(scenario.steps?.length) &&
          scenario.steps.every((step) => step.result?.status === "passed");
        const ids = [...new Set([...(key.startsWith("CP-") ? [key.slice(0, 6)] : []),
          ...(scenario.tags || []).map((t) => t.name?.replace(/^@/, "")).filter((t) => /^CP-\d{3}$/.test(t))])].sort();
        const uri = String(feature.uri || "").replaceAll("\\", "/");
        const safeFile = uri.includes(suite + "/") ? uri.slice(uri.indexOf(suite + "/")) : filename;
        if (scenarios.some((entry) => entry.key === key)) throw new Error("Duplicate Karate scenario: " + key);
        scenarios.push({
          key, ids, file: safeFile, line: scenario.line,
          durationMs: (scenario.steps || []).reduce((sum, step) => sum + (Number(step.result?.duration) || 0), 0) / 1000000,
          status: failed ? "failed" : passed ? "passed" : "not-run",
          ...(failed ? { failure: failureSummary(failed, key) } : {}),
        });
      }
    }
  }
  return scenarios.sort((a, b) => a.key.localeCompare(b.key));
}

function finishRun(run) {
  run.passed = run.cases.filter((entry) => entry.status === "passed").length;
  run.failed = run.cases.filter((entry) => entry.status === "failed").length;
  run.notRun = run.cases.length - run.passed - run.failed;
  if (!run.cases.length) run.blocked ||= "Zero scenarios executed";
  if (run.cases.some(entry => entry.key === 'TECH.ui-smoke' && entry.status !== 'passed')) run.blocked ||= 'Karate UI technical smoke did not pass';
  if (!run.cleaned) run.blocked ||= "Fixture cleanup is incomplete";
  if (run.fixtures?.created !== run.cases.length || run.fixtures?.closed !== run.fixtures?.created) {
    run.blocked ||= "Scenario and fixture lifecycle counts do not match";
  }
  if (run.cases.some(({ failure }) => failure && !["status", "match", "assert"].includes(failure.kind))) {
    run.blocked ||= "At least one Karate scenario failed outside a product assertion";
  }
  if (run.process?.code !== (run.failed ? 1 : 0)) run.blocked ||= "Unexpected Karate process exit";
  return run.blocked || run.notRun ? 2 : run.failed ? 1 : 0;
}

async function cleanupOwnedRun(run, controller, root, temp, prefix) {
  let closed = true;
  try { await controller.close(); }
  catch { closed = false; run.blocked ||= "Owned fixture/controller close failed"; }
  finally {
    run.fixtures = controller.counts();
    if (!closed || run.process?.cleanupVerified === false) { run.cleaned = false; run.retainedTemporaryDirectory = root; return; }
    try {
      const resolved = fs.realpathSync(root);
      if (path.dirname(resolved) !== temp || !path.basename(resolved).startsWith(prefix)) {
        throw new Error("Unsafe run cleanup path");
      }
      fs.rmSync(resolved, { recursive: true });
      run.cleaned = !fs.existsSync(resolved);
    } catch (error) {
      run.cleaned = false;
      run.blocked ||= error.message === "Unsafe run cleanup path" ? error.message : "Owned temporary report cleanup failed";
    }
  }
}

module.exports = { parseArgs, reportPathFor, writeReport, selectionTags, readCases, finishRun, cleanupOwnedRun, failureSummary };
