const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
test('browser bootstrap retains only typed mount state, never exception messages or rejection payloads', () => {
  const handlers = {}, window = { addEventListener(type, handler) { handlers[type] = handler; } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../../retail-demo-frontend-alumnos/tests/karate-ui/bootstrap.js'), 'utf8'), { window });
  assert.equal(window.__qaMount.phase, 'html');
  handlers.error({ error: { name: 'TypeError', message: 'PRIVATE_TOKEN' } });
  assert.equal(window.__qaMount.code, 'TypeError');
  handlers.unhandledrejection({ reason: { name: 'PRIVATE_TOKEN', message: 'PRIVATE_TOKEN' } });
  assert.equal(window.__qaMount.code, 'module-error');
  assert.doesNotMatch(JSON.stringify(window.__qaMount), /PRIVATE_TOKEN/);
});
test('smoke sends its observed probe object, not a quoted embedded-expression literal', () => {
  const source = fs.readFileSync(path.join(__dirname, 'support/ui-smoke.feature'), 'utf8');
  const expression = source.split(/\r?\n/).find(line => line.includes("qa.control('ui-action'" )).trim().replace(/^\* /, '');
  const mountState = { phase: 'html', code: null, rootChildren: 0, overlay: false };
  let observed;
  vm.runInNewContext(expression, { mountState, qa: { control(action, payload) { observed = payload.value; } } });
  assert.deepEqual(observed, mountState);
});
test('smoke behavior projection never returns selected DOM or driver text', () => {
  const source = fs.readFileSync(path.join(__dirname, 'support/observe-smoke.js'), 'utf8');
  const fn = vm.runInNewContext('(' + source + ')', { karate: {
    get() { return { text() { return 'PRIVATE_TOKEN'; }, script() { return { entry: 'smoke', selectorCount: 1, visible: true, domNameContains: false, domPriceMatches: false }; } }; },
    eval(expression) { new vm.Script(expression); return 'PRIVATE_TOKEN'; }
  } });
  const result = fn();
  assert.equal(result.driverTextType, 'string'); assert.equal(result.driverNameContains, false);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_TOKEN/);
});
