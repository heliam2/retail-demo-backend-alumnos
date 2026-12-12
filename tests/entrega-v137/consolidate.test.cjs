const test = require('node:test');
const assert = require('node:assert/strict');
const { consolidate, countByTool } = require('./consolidate.cjs');

const provenance = { inputFingerprintSha256: 'a'.repeat(64) };
const manifest = [
  { key: 'CP-023.quote', ids: ['CP-023'] },
  { key: 'CP-069.temuco', ids: ['CP-069'] },
];
const karate = {
  scope: 'candidatos-si', provenance, exitCode: 0, cleaned: true, inputsUnchanged: true, manifest,
  cases: manifest.map(row => ({ ...row, status: 'passed' })),
};
const metadata = { scope: 'candidatos-si', provenance, exitCode: 1, selectedCases: ['CP-023', 'CP-069'] };
const cleanup = { isolatedServicesStopped: true, temporaryCopyRemoved: true, sourceHashesUnchanged: true };
const playwright = {
  status: 'failed', completeness: { valid: true }, tests: [
    { cp: 'CP-023', variant: 'CP-023-01', status: 'failed', diagnostic: 'assertion', error: 'RAW_PAYLOAD' },
    { cp: 'CP-069', variant: 'CP-069-01', status: 'passed' },
  ],
};

test('the publication view counts each CP and tool pair once, regardless of variant count', () => {
  const extra = { key: 'CP-069.second', ids: ['CP-069'] };
  const allKarate = { ...karate, manifest: [...manifest, extra], cases: [...karate.cases, { ...extra, status: 'failed' }] };
  const result = countByTool(consolidate(allKarate, playwright, metadata, cleanup));
  assert.equal(result.uniqueCases, 2);
  assert.deepEqual(result.counts, { planned: 4, executed: 4, passed: 2, failed: 2, blocked: 0, notRun: 0 });
  assert.deepEqual(result.rows.map(({ cp, tool, status }) => [cp, tool, status]), [
    ['CP-023', 'Karate', 'passed'], ['CP-023', 'Playwright', 'failed'],
    ['CP-069', 'Karate', 'failed'], ['CP-069', 'Playwright', 'passed'],
  ]);
});

test('deduplicates CPs across tools, preserves variant results and distinguishes documented and direct risk coverage', () => {
  const result = consolidate(karate, playwright, metadata, cleanup);
  assert.deepEqual(result.counts, { planned: 2, passed: 1, failed: 1, blocked: 0, notRun: 0 });
  const [vat, shipping] = result.cases;
  assert.deepEqual(vat.variants.map(({ variant, tool, status }) => [variant, tool, status]), [
    ['CP-023.quote', 'Karate', 'passed'], ['CP-023-01', 'Playwright', 'failed'],
  ]);
  assert.deepEqual(vat.variants[1].riskTrace, { ids: ['R5', 'R7', 'R8'], coverage: 'documentary' });
  assert.deepEqual(shipping.variants[1].riskTrace, { ids: ['R2'], coverage: 'direct' });
  assert.doesNotMatch(JSON.stringify(result), /RAW_PAYLOAD/);
});

test('a missing, listed-only or blocked browser variant cannot turn a Karate PASS into a consolidated PASS', () => {
  const missing = consolidate(karate, { ...playwright, tests: playwright.tests.slice(0, 1) }, metadata, cleanup);
  assert.equal(missing.cases[1].status, 'not-run');
  const missingApi = consolidate({ ...karate, cases: karate.cases.slice(0, 1) }, playwright, metadata, cleanup);
  assert.equal(missingApi.cases[1].status, 'not-run');
  const listed = consolidate(karate, { ...playwright, status: 'listed' }, { ...metadata, listOnly: true }, cleanup);
  assert.equal(listed.counts.passed, 0);
  assert.equal(listed.counts.notRun, 2);
  const blocked = consolidate(karate, playwright, { ...metadata, exitCode: 2 }, cleanup);
  assert.equal(blocked.counts.blocked, 2);
});

test('rejects historical IDs, duplicate rows and reports from different snapshots', () => {
  assert.throws(() => consolidate(karate, playwright, { ...metadata, selectedCases: ['CP-075', 'CP-076'] }, cleanup), /scope|selection/i);
  assert.throws(() => consolidate(karate, { ...playwright, tests: [...playwright.tests, playwright.tests[0]] }, metadata, cleanup), /duplicate/i);
  assert.throws(() => consolidate(karate, playwright, {
    ...metadata, provenance: { inputFingerprintSha256: 'b'.repeat(64) },
  }, cleanup), /snapshot/i);
});
