const fs = require("node:fs");
const path = require("node:path");
const { createHash, randomBytes } = require("node:crypto");

const resources = new Set([
  "favicon.ico", "karate-labs-logo-ring.svg",
  ...["bootstrap.min.css", "bootstrap.min.js", "jquery.min.js", "jquery.tablesorter.min.js",
    "jquery-ui.min.js", "karate-report.css", "karate-report.js", "Resemble.js", "vis.min.js", "vis.min.css"].map((s) => "res/" + s),
]);
const mask = "[REDACTED]";
const csp = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
const jwtPattern = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const bcryptPattern = /\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}/g;
const emailPattern = /[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const rutPattern = /\b\d{1,2}\.\d{3}\.\d{3}-[0-9kK]\b/g;

function nativePathFor(project) {
  return path.join(project, "target", "khtml-" + randomBytes(8).toString("hex"));
}

function decodeForScan(value) {
  let result = String(value);
  for (let i = 0; i < 8; i++) {
    const next = result.replace(/\\u\{([a-f\d]{1,6})\}|\\u([a-f\d]{4})|\\x([a-f\d]{2})/gi,
      (_, a, b, c) => String.fromCodePoint(parseInt(a || b || c, 16)))
      .replace(/&#x([a-f\d]+);|&#(\d+);/gi, (_, h, d) => String.fromCodePoint(parseInt(h || d, h ? 16 : 10)))
      .replace(/&(amp|lt|gt|quot|apos|nbsp);/gi, (_, n) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " })[n.toLowerCase()])
      .replace(/\\([\\/"'])/g, "$1")
      .replace(/(?:%[a-f\d]{2})+/gi, (part) => { try { return decodeURIComponent(part); } catch { return part; } });
    if (next === result) return result;
    result = next;
  }
  return result;
}

const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function encodedPattern(value) {
  // Each character may independently use HTML, JSON/JS or URL encoding.
  return new RegExp([...value].map((c) => {
    const n = c.codePointAt(0), h = n.toString(16);
    const options = [escapeRx(c), "\\\\+u0*" + h.padStart(4, "0"), "\\\\+u\\{0*" + h + "\\}",
      "&(?:amp;)*#0*" + n + ";", "&(?:amp;)*#x0*" + h + ";"];
    if (n < 256) options.push("\\\\+x" + h.padStart(2, "0"));
    if (n < 128) options.push("%" + h.padStart(2, "0"));
    if ('\\/"\''.includes(c)) options.push("\\\\+" + escapeRx(c));
    const entity = { "&": "amp", "<": "lt", ">": "gt", '"': "quot", "'": "apos" }[c];
    if (entity) options.push("&(?:amp;)*" + entity + ";");
    return "(?:" + options.join("|") + ")";
  }).join(""), "gi");
}

function sensitiveIn(text) {
  const decoded = decodeForScan(text), found = new Set();
  for (const pattern of [jwtPattern, bcryptPattern, emailPattern, rutPattern,
    /\+56[\s-]*9[\s-]*\d{4}[\s-]*\d{4}/g]) {
    for (const match of decoded.matchAll(pattern)) found.add(match[0]);
  }
  // Only literal values, not expressions like f.customer.password or '#(token)'.
  const keyed = /\b(?:(?:current|new|wrong)?password(?:Hash)?|token|secret|controlSecret|v137ControlSecret|JWT_SECRET|authorization|set-cookie|cookie|x-v137-fixture|rut|street|phone|birthDate)\b["']?\s*([:=])(?!=|>)\s*(?:(["'])([^"'\r\n]+)\2|([^\s<>,;}]+))/gi;
  for (const match of decoded.matchAll(keyed)) {
    // A dotted property before ':' is an expression (e.g. ternary fallback),
    // not a JSON/JS field. Dotted literal assignments with '=' remain sensitive.
    if (match[1] === ":" && decoded[match.index - 1] === ".") continue;
    const tail = decoded.slice(match.index + match[0].length);
    if (match[2] && /^\s*(?:===?|!==?|[?+*/.-])/.test(tail)) continue;
    const value = match[3] || match[4];
    if (!value || value.includes(mask) || value.startsWith("#(") || value === "Bearer" ||
      /^(?:qa\.|f\.|body\.|response\.|controlSecret$|v137ControlSecret$|undefined$|null$|true$|false$)/.test(value)) continue;
    if (match[2] || /^(?:[a-f\d]{32,}|eyJ)/i.test(value)) found.add(value);
  }
  for (const match of decoded.matchAll(/\bBearer\s+([^\s<"',;}]+)/gi)) {
    if (!match[1].includes(mask) && !match[1].startsWith("#(")) found.add(match[1]);
  }
  for (const match of decoded.matchAll(/\b(?:Cookie|Set-Cookie)\s*:\s*([^\r\n<>]+)/gi)) {
    if (!match[1].includes(mask)) found.add(match[1]);
  }
  return found;
}

function sanitizeText(text, sensitive = []) {
  const values = [...new Set([...sensitive, ...sensitiveIn(text)])].filter((s) => typeof s === "string" && s.length > 1 && s !== mask).sort((a, b) => b.length - a.length);
  let result = String(text);
  for (const value of values) result = result.replace(encodedPattern(value), mask);
  assertSanitized(result, sensitive);
  return result;
}

function assertSanitized(text, sensitive = [], generic = true) {
  const decoded = decodeForScan(text);
  if (sensitive.some((s) => typeof s === "string" && s.length > 1 && decoded.toLowerCase().includes(s.toLowerCase())) ||
    (generic && sensitiveIn(text).size)) throw new Error("Sensitive data remains after report redaction; HTML withheld");
}

function fixtureSensitive() {
  const data = require("../helpers/v137-data");
  const delivery = require("./delivery-data.cjs");
  const values = [];
  function collect(value) {
    for (const [key, item] of Object.entries(value || {})) {
      if (typeof item === "object") collect(item);
      else if (/^(?:name|email|password|phone|birthDate|rut|street|label|updatedStreet)$/.test(key) && typeof item === "string") values.push(item);
    }
  }
  for (const value of [data.customer, data.registrant, data.updatedProfile, ...data.syntheticState().users, delivery.address, { updatedStreet: delivery.updatedStreet }]) collect(value);
  // Additional synthetic login fixture values are intentionally not reportable.
  values.push("Synthetic123!", "CP-027 Customer");
  return values;
}

function walk(directory, relative = "") {
  return fs.readdirSync(path.join(directory, relative), { withFileTypes: true }).flatMap((entry) => {
    const name = relative ? relative + "/" + entry.name : entry.name;
    if (entry.isSymbolicLink()) throw new Error("Symbolic link in report asset tree");
    return entry.isDirectory() ? walk(directory, name) : [name];
  }).sort();
}

function featureName(file) { return file.replace(/\.feature$/, "").replaceAll("/", ".") + ".html"; }
function counts(cases) {
  return { scenarios: cases.length, passed: cases.filter((c) => c.status === "passed").length, failed: cases.filter((c) => c.status === "failed").length };
}

function validateNative(files, cases) {
  if (!cases.length || cases.some((c) => !["passed", "failed"].includes(c.status))) throw new Error("Native HTML requires actual complete scenario counts");
  const summary = files.get("karate-summary.html").toString();
  const rows = [...summary.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/g)].filter((m) => /<td/.test(m[0]));
  const expectedFiles = [...new Set(cases.map((c) => featureName(c.file)))];
  if (rows.length !== expectedFiles.length) throw new Error("Native summary feature count mismatch");
  const links = [];
  for (const name of expectedFiles) {
    const selected = cases.filter((c) => featureName(c.file) === name), expected = counts(selected);
    const row = rows.find((m) => m[0].includes('href="' + name + '"'))?.[0];
    const nums = [...(row || "").matchAll(/<td class="num">(\d+)<\/td>/g)].map((m) => Number(m[1]));
    if (nums[0] !== expected.passed || nums[1] !== expected.failed || nums[2] !== expected.scenarios) throw new Error("Native summary scenario count mismatch");
    const html = files.get(name).toString();
    for (const [id, number] of [["pass", expected.passed], ["fail", expected.failed]]) {
      if (Number(html.match(new RegExp('<div id="nav-' + id + '"[^>]*>(\\d+)</div>'))?.[1]) !== number) throw new Error("Native feature count mismatch");
    }
    const scenarios = html.split('<div class="scenario">').slice(1);
    if (scenarios.length !== selected.length) throw new Error("Native scenario count mismatch");
    for (const record of selected) {
      const scenario = scenarios.filter((s) => s.match(/<span class="scenario-name">([^<]*)<\/span>/)?.[1].startsWith(record.key + " "));
      const block = scenario[0];
      const key = /^(?:CP-\d{3}\.[a-z0-9-]+|TECH\.(?:address-update|ui-smoke))$/.test(record.key) ? record.key : "unrecognized";
      if (scenario.length !== 1) throw new Error("Native scenario name mismatch [key=" + key + ";matches=" + scenario.length + "]");
      const nativeStatus = block.match(/class="scenario-time (passed|failed)"/)?.[1] || "missing";
      if (nativeStatus !== record.status) throw new Error("Native scenario outcome mismatch [key=" + key + ";actual=" + nativeStatus + ";expected=" + record.status + "]");
      const stepCount = [...block.matchAll(/class="step-cell (?:passed|failed|skipped)"/g)].length;
      if (!stepCount) throw new Error("Native scenario steps missing [key=" + key + ";steps=0]");
      const anchor = block.match(/<div class="scenario-heading" id="([^"]+)"/)[1];
      links.push({ key: record.key, href: name + "#" + encodeURIComponent(anchor) });
    }
  }
  return { counts: counts(cases), cases: links };
}

function validateLinks(files) {
  for (const [name, bytes] of files) {
    if (!name.endsWith(".html") && !name.endsWith(".svg")) continue;
    const text = bytes.toString();
    if (/posthog|\bon\w+\s*=|<\s*(?:iframe|object|embed|base|form)\b/i.test(text)) throw new Error("Active report content is not allowed");
    for (const m of text.matchAll(/\b(?:href|src)="([^"]*)"/g)) {
      const url = m[1];
      if (url.startsWith("#") || url === "https://karatelabs.io") continue;
      if (/^[a-z]+:|^\/|\\|\.\./i.test(url) || !files.has(url.split("#")[0])) throw new Error("Remote or missing native report link");
    }
    for (const script of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (/\bsrc="res\/[\w.-]+\.js"/.test(script[1]) || /type="application\/json"/.test(script[1])) continue;
      if (name !== "karate-timeline.html") throw new Error("Unexpected active inline script in native report");
      const code = script[2].trim();
      const data = code.match(/^var groups = (\[[\s\S]*?\]);\s*var items = (\[[\s\S]*?\]);$/);
      if (data) { JSON.parse(data[1]); JSON.parse(data[2]); continue; }
      if (code.replace(/\s/g, "") !== "varcontainer=document.getElementById('visualization');vartimeline=newvis.Timeline(container);timeline.setOptions({groupOrder:'content'});timeline.setGroups(newvis.DataSet(groups));timeline.setItems(newvis.DataSet(items));") throw new Error("Unknown timeline script");
    }
  }
}

function publishNative({ raw, destination, cases, sensitive = [] }) {
  if (fs.existsSync(destination)) throw new Error("Native report destination already exists");
  if (!/^khtml-[a-f\d]{16}$/.test(path.basename(destination)) || path.basename(path.dirname(destination)) !== "target") throw new Error("Unsafe native report destination");
  const htmlNames = new Set(["karate-summary.html", "karate-tags.html", "karate-timeline.html", ...cases.map((c) => featureName(c.file))]);
  const files = new Map();
  // Exercise the actual sanitizer with canaries without placing them in any report.
  const canary = "NativeCanary<&\"'2026!";
  assertSanitized(sanitizeText(JSON.stringify({ password: canary }), [...sensitive, canary]), [...sensitive, canary]);
  for (const name of walk(raw)) {
    if (htmlNames.has(name)) {
      const html = sanitizeText(fs.readFileSync(path.join(raw, name), "utf8"), sensitive);
      if (!html.includes("<head>")) throw new Error("Native HTML head is missing");
      files.set(name, Buffer.from(html.replace("<head>", '<head>\n<meta http-equiv="Content-Security-Policy" content="' + csp + '"/>')));
    } else if (resources.has(name)) {
      const data = fs.readFileSync(path.join(raw, name));
      assertSanitized(data.toString("utf8"), sensitive, false);
      files.set(name, data);
    } else if (/\.html$|^res\//i.test(name)) throw new Error("Unexpected native report asset outside the allowlist");
    // No raw JSON, karate-json.txt, HTTP log, classpath dump or unneeded image is copied.
  }
  if ([...htmlNames].some((name) => !files.has(name))) throw new Error("Native report HTML is missing");
  validateLinks(files);
  const verified = validateNative(files, cases);
  let owned = false;
  try {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.mkdirSync(destination); // Exclusive ownership; never merge with an earlier run.
    owned = true;
    for (const [name, data] of files) {
      const target = path.join(destination, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, data, { flag: "wx" });
    }
    // Re-read the complete durable tree before declaring it usable.
    for (const name of walk(destination)) assertSanitized(fs.readFileSync(path.join(destination, name), "utf8"), sensitive, name.endsWith(".html"));
    return { status: "usable", summary: path.join(destination, "karate-summary.html"), directory: destination,
      ...verified, files: files.size, security: { checked: true, actualSecrets: true, sentinels: true,
        checks: ["known fixture PII/credentials", "actual controller secret", "JWT/bcrypt/email/RUT/phone patterns", "HTML entities/JS/JSON/URL encodings", "asset allowlist and links", "native counts/outcomes", "telemetry and active content"],
        limitations: "HTTP logs disabled; sensitive values masked in native steps/failures. Pattern checks are not a general-purpose DLP guarantee." } };
  } catch (error) {
    if (owned) fs.rmSync(destination, { recursive: true });
    throw error;
  }
}

function artifactLedger(directory, type) {
  return walk(directory).map((file) => {
    const filename = path.join(directory, file), data = fs.readFileSync(filename);
    return { path: filename, type, bytes: data.length, sha256: createHash("sha256").update(data).digest("hex"),
      state: "present", custody: "local filesystem; operator controls distribution; not uploaded by runner" };
  });
}

module.exports = { nativePathFor, decodeForScan, sanitizeText, assertSanitized, fixtureSensitive, publishNative, artifactLedger };
