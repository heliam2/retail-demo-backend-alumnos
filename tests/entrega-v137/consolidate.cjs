// Read two existing official reports; never execute tests or rewrite evidence.
const fs = require('node:fs');
const path = require('node:path');
const { campaign } = require('./campaign.cjs');

function index(rows, key) {
  const entries = new Map();
  for (const row of rows) {
    const id = row[key];
    if (entries.has(id)) throw new Error(`Duplicate variant: ${id}`);
    entries.set(id, row);
  }
  return entries;
}

function variantStatus(row, usable, listed = false) {
  if (listed) return 'not-run';
  if (!usable) return 'blocked';
  if (/^(tooling-|test-timeout|test-error)/.test(row?.diagnostic || '') ||
      ['blocked', 'timedOut', 'interrupted'].includes(row?.status)) return 'blocked';
  return ['passed', 'failed'].includes(row?.status) ? row.status : 'not-run';
}

function consolidate(karate, playwright, metadata, cleanup) {
  const selected = metadata.selectedCases || [];
  if (karate.scope !== campaign.name || metadata.scope !== campaign.name ||
      selected.length !== campaign.e2e.length || !campaign.e2e.every(id => selected.includes(id))) {
    throw new Error('Select two reports from the current candidatos-si scope');
  }
  const fingerprint = karate.provenance?.inputFingerprintSha256;
  if (!/^[a-f0-9]{64}$/.test(fingerprint || '') || fingerprint !== metadata.provenance?.inputFingerprintSha256) {
    throw new Error('Reports must use the same input snapshot');
  }

  const frontend = require('../../../retail-demo-frontend-alumnos/tests/e2e/oficial-manifest.json').variants
    .filter(row => selected.includes(row.cp));
  if (frontend.length !== campaign.e2e.length || !campaign.e2e.every(cp => frontend.some(row => row.cp === cp))) {
    throw new Error('The checkout Playwright inventory must have one variant per CP');
  }
  const backend = index(karate.manifest, 'key');
  for (const [key, cp] of [['CP-023.quote', 'CP-023'], ['CP-069.temuco', 'CP-069']]) {
    if (!backend.get(key)?.ids.includes(cp)) throw new Error(`Missing required Karate inventory variant: ${key}`);
  }
  const apiRows = index(karate.cases, 'key');
  const uiRows = index(playwright.tests, 'variant');
  if ([...apiRows.keys()].some(key => !backend.has(key)) ||
      [...uiRows].some(([variant, row]) => !frontend.some(entry => entry.variant === variant && entry.cp === row.cp))) {
    throw new Error('Report contains an unexpected variant');
  }

  const karateUsable = [0, 1].includes(karate.exitCode) && !karate.blocked && karate.cleaned && karate.inputsUnchanged;
  const playwrightUsable = [0, 1].includes(metadata.exitCode) && playwright.completeness?.valid &&
    ['passed', 'failed'].includes(playwright.status) && cleanup.isolatedServicesStopped &&
    cleanup.temporaryCopyRemoved && cleanup.sourceHashesUnchanged;
  const byCp = new Map();
  const add = (cp, tool, variant, status) => {
    if (!byCp.has(cp)) byCp.set(cp, []);
    const riskTrace = frontend.find(row => row.cp === cp)?.riskTrace;
    byCp.get(cp).push({ tool, variant, status, ...(riskTrace ? { riskTrace } : {}) });
  };
  for (const { key, ids } of backend.values()) {
    for (const cp of ids) add(cp, 'Karate', key, variantStatus(apiRows.get(key), karateUsable));
  }
  for (const { cp, variant } of frontend) {
    add(cp, 'Playwright', variant, variantStatus(uiRows.get(variant), playwrightUsable, metadata.listOnly));
  }
  const cases = [...byCp].sort(([a], [b]) => a.localeCompare(b)).map(([id, variants]) => ({
    id, variants,
    status: variants.some(row => row.status === 'failed') ? 'failed' :
      variants.some(row => row.status === 'blocked') ? 'blocked' :
        variants.every(row => row.status === 'passed') ? 'passed' : 'not-run',
  }));
  const count = status => cases.filter(row => row.status === status).length;
  return { scope: campaign.name, inputFingerprintSha256: fingerprint,
    counts: { planned: cases.length, passed: count('passed'), failed: count('failed'),
      blocked: count('blocked'), notRun: count('not-run') }, cases };
}

function countByTool(report) {
  const rows = report.cases.flatMap(({ id: cp, variants }) =>
    [...new Set(variants.map(row => row.tool))].map(tool => {
      const selected = variants.filter(row => row.tool === tool);
      const status = ['failed', 'blocked', 'not-run'].find(value =>
        selected.some(row => row.status === value)) || 'passed';
      return { cp, tool, status, variants: selected };
    }));
  const count = (group, status) => group.filter(row => row.status === status).length;
  const counts = group => ({ planned: group.length,
    executed: count(group, 'passed') + count(group, 'failed'), passed: count(group, 'passed'),
    failed: count(group, 'failed'), blocked: count(group, 'blocked'), notRun: count(group, 'not-run') });
  const byTool = Object.fromEntries([...new Set(rows.map(row => row.tool))]
    .map(tool => [tool, counts(rows.filter(row => row.tool === tool))]));
  return { scope: report.scope, inputFingerprintSha256: report.inputFingerprintSha256,
    countingMode: 'cp-by-tool', uniqueCases: report.cases.length, counts: counts(rows), byTool, rows };
}

if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    const byTool = args[0] === '--by-tool';
    if (byTool) args.shift();
    const [backendReport, frontendReport, ...extra] = args;
    if (!backendReport || !frontendReport || extra.length) {
      throw new Error('Usage: node tests/entrega-v137/consolidate.cjs [--by-tool] <karate.json> <playwright-results.json>');
    }
    const read = filename => JSON.parse(fs.readFileSync(filename, 'utf8'));
    const directory = path.dirname(frontendReport);
    const result = consolidate(read(backendReport), read(frontendReport), read(path.join(directory, 'metadata.json')),
      read(path.join(directory, 'cleanup.json')));
    console.log(JSON.stringify(byTool ? countByTool(result) : result, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

module.exports = { consolidate, countByTool };
