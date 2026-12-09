const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { deliveryCases } = require('./migration-cases.cjs');

test('teacher admin fixtures retain the exact original HEAD values without expanding official scope', () => {
  const expected = { email: 'admin@demo.cl', password: 'Admin1234' };
  assert.deepEqual(require('../helpers/datos').USUARIOS.admin, expected);
  const source = fs.readFileSync(path.join(__dirname, '../karate-config.js'), 'utf8');
  const config = vm.runInNewContext(source + '\nfn();', {
    karate: { env: 'local', configure() {} }, java: { lang: { System: { getenv: () => null } } },
  });
  assert.deepEqual(JSON.parse(JSON.stringify(config.usuarios.admin)), expected);
  assert.deepEqual(deliveryCases('CP-074'), []);
  assert.equal(deliveryCases().length, 73);
});
