const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
test('all direct Karate locators remain valid JavaScript under the pinned 1.5.2 selector encoding', () => {
  // DriverOptions.selector (v1.5.2) concatenates locator inside double quotes without escaping it.
  const files = ['support/ui-smoke.feature','componentes/ui-components.feature','integracion/ui-integration.feature','support/observe-smoke.js'];
  const pattern = /(?<![\w.])(?:d\.)?(?:waitFor|click|input|clear|text)\(\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/g;
  const selectors = [];
  for (const file of files) {
    const matches = [...fs.readFileSync(path.join(__dirname, file), 'utf8').matchAll(
      file.endsWith('.js') ? /\bd\.(?:text|click|input|clear)\(\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/g : pattern)];
    assert.ok(matches.length, file + ': at least one direct locator must be inspected');
    for (const [ , literal ] of matches) {
      const selector = vm.runInNewContext(literal);
      selectors.push(selector);
      const expression = 'document.querySelector("' + selector + '")';
      assert.doesNotThrow(() => new vm.Script(expression), file + ': direct locator must not break the pinned driver encoding');
    }
  }
  assert.ok(selectors.some(value => value.replace(/["']/g, '') === '[data-testid=product-card-1]'));
  assert.ok(selectors.some(value => value.replace(/["']/g, '') === 'a[href=/wishlist]'));
});
