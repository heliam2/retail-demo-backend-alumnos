const test = require('node:test');
const assert = require('node:assert/strict');
const { failureSummary } = require('./harness.cjs');
test('mount diagnostics preserve only allowlisted technical codes, not raw error text', () => {
  const step = { name: 'match mountState contains expected', line: 12, result: { error_message:
    '$ | not equal | actual has missing key (MAP:MAP)\n{"phase":"module-error","code":"SyntaxError","rootChildren":0,"overlay":true}\n{"phase":"mounted"}\nPRIVATE_TOKEN' } };
  const result = failureSummary(step, 'TECH.ui-smoke');
  assert.deepEqual(result.mountState, { phase: 'module-error', code: 'SyntaxError', rootChildren: 0, overlay: true });
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_TOKEN/);
});
