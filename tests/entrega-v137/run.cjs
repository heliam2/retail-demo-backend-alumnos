const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawn, spawnSync } = require("node:child_process");
const { createHash, randomBytes, randomUUID } = require("node:crypto");
const { startController } = require("./fixtures.cjs");
const { assertSelection, deliveryCases, exclusions } = require("./migration-cases.cjs");
const { parseArgs, reportPathFor, writeReport, readCases, selectionTags, finishRun, cleanupOwnedRun } = require("./harness.cjs");
const { nativePathFor, sanitizeText, assertSanitized, fixtureSensitive, publishNative, artifactLedger } = require("./native-report.cjs");
const { superviseChild } = require('./ui-process.cjs');
const { campaign, summarizeCases } = require('./campaign.cjs');

const project = path.resolve(__dirname, "../..");
const suite = "tests/entrega-v137";
const prefix = "qa-retail-karate-v137-";
const now = () => new Date().toISOString();

function jbang() {
  if (process.platform !== "win32") return "jbang";
  // The installed CMD launches the command assembled by jbang.jar.
  const found = spawnSync("where.exe", ["jbang.cmd"], { encoding: "utf8", windowsHide: true });
  for (const file of found.stdout?.trim().split(/\r?\n/) || []) {
    if (!file) continue;
    const jar = path.join(path.dirname(fs.realpathSync(file)), "jbang.jar");
    if (fs.existsSync(jar)) return file;
  }
  throw new Error("The local JBang distribution (jbang.cmd next to jbang.jar) is unavailable; no installation attempted");
}

function hashSources() {
  const hash = createHash("sha256");
  const source = path.join(project, "src");
  for (const name of fs.readdirSync(source, { recursive: true }).sort()) {
    const file = path.join(source, name);
    if (fs.statSync(file).isFile()) hash.update(name.replaceAll("\\", "/") + "\0").update(fs.readFileSync(file));
  }
  return hash.digest("hex");
}

function snapshotInputs(expected) {
  const paths = new Set(["package.json", "package-lock.json", "openapi.yaml", "tests/helpers/v137-data.js",
    ...expected.map((entry) => entry.source)]);
  for (const directory of ["src", suite]) {
    for (const name of fs.readdirSync(path.join(project, directory), { recursive: true })) {
      const filename = directory + "/" + name.replaceAll("\\", "/");
      if (fs.statSync(path.join(project, filename)).isFile() && /\.(?:js|cjs|feature)$/.test(filename)) paths.add(filename);
    }
  }
  return [...paths].sort().map((filename) => {
    const bytes = fs.readFileSync(path.join(project, filename));
    return { file: filename, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
  });
}

function gitHead() {
  const result = spawnSync("git", ["rev-parse", "HEAD"], { cwd: project, encoding: "utf8", windowsHide: true });
  return result.status === 0 && /^[a-f0-9]{40}$/i.test(result.stdout.trim()) ? result.stdout.trim() : null;
}

function launch(args, control, secret, onInterrupt) {
  const executable = jbang();
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(BASE_URL|HTTP_PROXY|HTTPS_PROXY|ALL_PROXY|JAVA_TOOL_OPTIONS|JDK_JAVA_OPTIONS|_JAVA_OPTIONS|JBANG_JAVA_OPTIONS)$/i.test(key)) {
      delete env[key];
    }
  }
  env.NO_PROXY = "127.0.0.1,localhost";
  env.KARATE_TELEMETRY = "false";
  delete env.KARATE_META;
  env.QA_V137_CONTROL_URL = control;
  env.QA_V137_CONTROL_SECRET = secret;
  const processArgs = [
    "run", "--offline", "-Djava.net.useSystemProxies=false",
    "io.karatelabs:karate-core:1.5.2:all", ...args,
  ];
  const settings = {
    cwd: project, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
  };
  let child;
  if (process.platform === "win32") {
    const command = [executable, ...processArgs].map((arg) => {
      if (/["%!&|<>^\r\n]/.test(arg)) throw new Error("Unsupported character in a local runner path");
      return '"' + arg + '"';
    }).join(" ");
    child = spawn(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", '"' + command + '"'],
      { ...settings, windowsVerbatimArguments: true });
  } else child = spawn(executable, processArgs, settings);
  // Requests and credentials must not appear in this runner's terminal or durable evidence.
  let cliHint = "";
  const cancellation = new AbortController();
  const interrupt = () => { onInterrupt?.(); cancellation.abort(); };
  return superviseChild(child, { signal: cancellation.signal, setup() {
    for (const stream of [child.stdout, child.stderr]) stream.on('data', part => {
      const version = part.toString().match(/Karate version:\s*([0-9.]+)/); if (version) cliHint = version[1];
    });
    process.once('SIGINT', interrupt); process.once('SIGTERM', interrupt);
  } }).then(result => ({ ...result, version: cliHint || null })).finally(() => {
    process.removeListener("SIGINT", interrupt);
    process.removeListener("SIGTERM", interrupt);
  });
}

async function main() {
  if (process.env.BASE_URL) throw new Error("BASE_URL is not allowed; the official runner owns its loopback target");
  const { selected, reportPath: suppliedReportPath, scope } = parseArgs(process.argv.slice(2));
  const reportPath = suppliedReportPath || reportPathFor(project);
  const htmlDirectory = nativePathFor(project);
  const ledgerPath = reportPath.replace(/\.json$/, ".artifacts.json");
  if (fs.existsSync(ledgerPath)) throw new Error("Artifact ledger path already exists");
  const sensitive = new Set(fixtureSensitive());
  const expected = deliveryCases(selected, scope);
  if (!expected.length) throw new Error(selected + " is outside the active backend delivery scope");
  const frontendProject = path.resolve(project, '../retail-demo-frontend-alumnos');
  const provenanceModule = path.join(frontendProject, 'tests/e2e/local-provenance.cjs');
  const captureProvenance = fs.existsSync(provenanceModule) ? require(provenanceModule).captureProvenance : null;
  const provenance = captureProvenance ? captureProvenance(frontendProject, project) : null;
  if (expected.some(entry => entry.runtime === 'karate-ui' || entry.key === 'TECH.ui-smoke') && !provenance) {
    throw new Error('The sibling frontend and its provenance module are required for Karate UI');
  }
  const temp = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(temp, prefix));
  const output = path.join(root, "reports");
  const run = {
    id: randomUUID(), startedUtc: now(), mode: "local synthetic fixtures / v137-local",
    command: "npm.cmd run karate:oficial" + (selected || scope ? ' --' : '') + (scope ? ' --scope ' + scope : '') + (selected ? ' ' + selected : ''),
    cwd: project, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    authorization: sanitizeText(process.env.QA_V137_AUTHORIZATION_REF?.trim() || "not-recorded"),
    operator: sanitizeText(process.env.QA_V137_OPERATOR?.trim() || "not-recorded"),
    evidencePolicy: "Sanitized JSON and native HTML written locally; raw temporary reports deleted; this runner does not upload artifacts. Invocation alone does not establish authorization.",
    selected: selected || "official backend delivery", scope: scope || 'full', exclusions: scope ? campaign.exclusions : exclusions, backendCommit: gitHead(), sourceSha256: hashSources(),
    sourceSnapshot: snapshotInputs(expected),
    provenance,
    dataSha256: fs.existsSync(path.join(project, "data.json")) ? createHash("sha256").update(fs.readFileSync(path.join(project, "data.json"))).digest("hex") : null,
    html: { status: "withheld", reason: "Native HTML has not passed safety and consistency verification" },
    karate: "1.5.2", node: process.version, fixture: "owned isolated API and React fixtures; see the explicit boundary and runtime of each variant",
    expected: expected.length, manifest: expected.map((entry) => ({ ...entry,
      command: "npm.cmd run karate:oficial -- " + (entry.ids[0] || entry.key),
      fixture: entry.runtime === 'karate-ui' || entry.key === 'TECH.ui-smoke'
        ? 'real React target, AuthProvider, router and api.js / controlled HTTP transport / owned browser and frontend copy'
        : entry.level === "componentes" ? "real routes / dependency doubles / synthetic state" : "real routes, repositories and disposable disk / synthetic state",
      cleanup: "Close owned loopback server and remove owned scenario copy after each independent scenario",
    })), cases: [],
  };
  let controller;
  try {
    controller = await startController(root, project, randomBytes(32).toString("hex"), (value) => sensitive.add(value));
    sensitive.add(controller.secret);
  } catch (error) {
    fs.rmdirSync(root);
    throw error;
  }
  // Retain the controller's secret only in memory and the child process environment.
  try {
    const args = ["-T", "1", "-g", suite, "-e", "v137-local", "-o", root, "-r", output, "-f", "html,cucumber:json",
      ...selectionTags(selected, scope).flatMap((tag) => ["-t", tag]), suite];
    run.selection = args.map((arg) => arg === root || arg === output ? "<temporary directory>" : arg);
    run.process = await launch(args, controller.url, controller.secret, () => controller.interrupt());
    if (run.process.blocked) run.blocked = run.process.blocked;
    if (run.process.interrupted) run.blocked = 'Execution interrupted or exceeded its safety deadline';
    if (!run.process.cleanupVerified) run.blocked = 'Owned Karate process tree shutdown was not verified';
    run.cases = readCases(output);
    if (run.process.version !== "1.5.2") throw new Error("Could not verify Karate 1.5.2 at execution");
    assertSelection(run.cases, expected);
    run.html = publishNative({ raw: output, destination: htmlDirectory, cases: run.cases, sensitive: [...sensitive] });
    for (const record of run.cases) record.html = run.html.cases.find((entry) => entry.key === record.key).href;
  } catch (error) {
    run.blocked = sanitizeText(error.message, [...sensitive]);
    if (run.html.status !== "usable") run.html.reason = run.blocked;
  } finally {
    await cleanupOwnedRun(run, controller, root, temp, prefix);
  }
  run.endedUtc = now();
  run.uiDiagnostics = controller.diagnostics();
  run.sourceSnapshotAfter = snapshotInputs(expected);
  run.inputsUnchanged = JSON.stringify(run.sourceSnapshot) === JSON.stringify(run.sourceSnapshotAfter);
  if (captureProvenance && captureProvenance(frontendProject, project).inputFingerprintSha256 !== provenance.inputFingerprintSha256) run.inputsUnchanged = false;
  run.dataSha256After = fs.existsSync(path.join(project, "data.json")) ? createHash("sha256").update(fs.readFileSync(path.join(project, "data.json"))).digest("hex") : null;
  if (!run.inputsUnchanged || run.dataSha256 !== run.dataSha256After) run.blocked ||= "Execution inputs changed during the run";
  run.exitCode = finishRun(run);
  run.cpBalance = summarizeCases(run.cases, [...new Set(expected.flatMap(entry => entry.ids))].sort(), expected);
  if ((!run.cleaned || run.blocked) && run.html.status === "usable") {
    // Only this run can own this exclusive, validated destination.
    fs.rmSync(htmlDirectory, { recursive: true });
    run.html = { status: "withheld", reason: run.blocked || "Cleanup was not verified" };
    for (const record of run.cases) delete record.html;
  }
  run.artifactLedger = ledgerPath;
  run.cleanup = { rawReportsDeleted: run.cleaned, syntheticCopiesDeleted: run.cleaned, ownedServers: run.fixtures };
  assertSanitized(JSON.stringify(run), [...sensitive], false);
  writeReport(reportPath, run);
  const jsonBytes = fs.readFileSync(reportPath);
  writeReport(ledgerPath, { runId: run.id, cleanup: run.cleanup, html: run.html.status,
    artifacts: [...(run.html.status === "usable" ? artifactLedger(htmlDirectory, "native-html") : []),
      { path: reportPath, type: "sanitized-json", bytes: jsonBytes.length, sha256: createHash("sha256").update(jsonBytes).digest("hex"),
        state: "present", custody: "local filesystem; operator controls distribution; not uploaded by runner" }],
    selfInventory: "This ledger is not self-hashed; all result artifacts are inventoried" });
  console.log("Sanitized local JSON report: " + reportPath);
  if (run.html.status === "usable") console.log("Sanitized native Karate HTML summary: " + run.html.summary);
  else console.log("Native Karate HTML withheld: " + run.html.reason);
  console.log("Local artifact ledger: " + ledgerPath);
  if (run.blocked) console.error("Blocked: " + run.blocked);
  for (const failure of run.cases.filter((entry) => entry.status !== "passed")) {
    console.log(failure.key + " " + failure.status + " " + JSON.stringify(failure.failure || {}));
  }
  console.log("Karate v1.37: " + run.passed + " passed, " + run.failed + " failed, " + run.notRun + " not run; cleanup=" + run.cleaned);
  return run.exitCode;
}

main().then((code) => { process.exitCode = code; }).catch((error) => {
  console.error(sanitizeText(error.message, fixtureSensitive()));
  process.exitCode = 2;
});
