const test = require('node:test');
const assert = require('node:assert/strict');
const { campaign, summarizeCases } = require('./campaign.cjs');
const { parseArgs } = require('./harness.cjs');
const { deliveryCases, exclusions } = require('./migration-cases.cjs');
const { readFileSync } = require('node:fs');

test('CP-012, CP-013, CP-037 and CP-038 are outside the executable Karate scope', () => {
  const excluded = ['CP-012', 'CP-013', 'CP-037', 'CP-038'];
  for (const scope of [undefined, 'candidatos-si']) {
    const inventory = deliveryCases(undefined, scope);
    for (const id of excluded) {
      assert.deepEqual(deliveryCases(id, scope), []);
      assert.equal(inventory.some(row => row.ids.includes(id)), false);
    }
  }
  for (const id of excluded) {
    assert.ok(exclusions.some(item => item.id === id));
    assert.ok(campaign.exclusions.some(item => item.id === id));
  }
  assert.doesNotMatch(readFileSync(__dirname + '/integracion/ui-integration.feature', 'utf8'), /@CP-03[78]\b/);
  for (const file of ['ui-components.feature', 'ui-server-rules.feature']) {
    assert.doesNotMatch(readFileSync(__dirname + '/componentes/' + file, 'utf8'), /@CP-01[23]\b/);
  }
});

test('delivery campaign has 43 unique Karate CPs and two Playwright variants under existing CPs', () => {
  assert.equal(campaign.karate.length, 43);
  assert.equal(new Set(campaign.karate).size, 43);
  assert.deepEqual(campaign.e2e, ['CP-023', 'CP-069']);
  assert.ok(campaign.exclusions.some(({ id }) => id === 'CP-031'));
  assert.equal(campaign.planned, 43);
  assert.equal(campaign.planned, new Set([...campaign.karate, ...campaign.e2e]).size);
  for (const cp of ['CP-056', 'CP-057', 'CP-059', 'CP-060', 'CP-040', 'CP-067']) {
    assert.equal(campaign.karate.includes(cp), false);
  }
});

test('the published delivery excludes CP-015 and CP-039 from discovery and individual selection', () => {
  for (const id of ['CP-015', 'CP-039']) {
    assert.ok(campaign.exclusions.some(item => item.id === id));
    assert.deepEqual(deliveryCases(id, 'candidatos-si'), []);
    assert.deepEqual(deliveryCases(id), []);
  }
  for (const file of ['ui-integration.feature', 'ui-server-persistence.feature']) {
    assert.doesNotMatch(readFileSync(__dirname + '/integracion/' + file, 'utf8'), /@CP-(015|039)\b/);
  }
});

test('CP-047 is excluded from Karate without removing the CP-072 purchase eligibility check', () => {
  const variant = 'CP-047.ui-visitor-review';
  assert.ok(exclusions.some(({ id }) => id === 'CP-047'));
  assert.ok(campaign.exclusions.some(({ id }) => id === 'CP-047'));
  assert.ok(!campaign.karate.includes('CP-047'));
  for (const scope of [undefined, 'candidatos-si']) {
    assert.deepEqual(deliveryCases('CP-047', scope), []);
    assert.deepEqual(deliveryCases(variant, scope), []);
    assert.ok(!deliveryCases(undefined, scope).some(({ ids }) => ids.includes('CP-047')));
    assert.deepEqual(deliveryCases('CP-072', scope).map(({ key }) => key), ['CP-072.no-prior-purchase']);
  }
  assert.doesNotMatch(readFileSync(__dirname + '/componentes/ui-components.feature', 'utf8'), /CP-047\b/);
});
test('scope is additive and invalid or empty scopes are rejected', () => {
  assert.deepEqual(parseArgs(['--scope', 'candidatos-si', 'CP-010']), { selected: 'CP-010', reportPath: undefined, scope: 'candidatos-si' });
  assert.throws(() => parseArgs(['--scope', 'all']), /scope|Usage/);
  assert.throws(() => parseArgs(['--scope']), /scope|Usage/);
});
test('strict manifest includes redesigned CPs and paired server variants without changing legacy default', () => {
  assert.equal(deliveryCases().length, 73);
  const strict = deliveryCases(undefined, 'candidatos-si');
  assert.equal(new Set(strict.flatMap(row => row.ids)).size, 43);
  assert.equal(strict.filter(row => row.runtime === 'karate-ui').length, 9);
  assert.equal(strict.length, 85);
  for (const id of ['CP-035', 'CP-036']) {
    assert.equal(deliveryCases(id, 'candidatos-si').length, 2);
  }
});
test('CP balance deduplicates shared IDs, retains failures and distinguishes not-run', () => {
  const rows = [{ key: 'a', ids: ['CP-017', 'CP-018'], status: 'passed' },
    { key: 'b', ids: ['CP-017'], status: 'failed' }];
  const result = summarizeCases(rows, ['CP-017', 'CP-018', 'CP-019']);
  assert.deepEqual(result.counts, { planned: 3, implemented: 2, executed: 2, passed: 1, failed: 1, blocked: 0, notRun: 1 });
  assert.equal(result.cases.find(row => row.id === 'CP-017').status, 'failed');
  assert.throws(() => summarizeCases([...rows, rows[0]], ['CP-017']), /Duplicate/);
});
test('one passing variant cannot approve a CP when another expected variant is absent', () => {
  const inventory = [{ key: 'CP-011.api', ids: ['CP-011'] }, { key: 'CP-011.ui', ids: ['CP-011'] }];
  const rows = [{ ...inventory[0], status: 'passed' }];
  const result = summarizeCases(rows, ['CP-011'], inventory);
  assert.equal(result.counts.passed, 0);
  assert.equal(result.cases[0].status, 'not-run');
  assert.deepEqual(result.cases[0].missingVariants, ['CP-011.ui']);
  assert.equal(summarizeCases([{ ...rows[0], status: 'failed' }], ['CP-011'], inventory).cases[0].status, 'failed');
});
