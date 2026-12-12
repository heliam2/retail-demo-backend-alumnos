const groups = [
  ['componentes/ui-components', 'karate-ui', [
    'CP-010.ui-catalogue', 'CP-011.ui-lower', 'CP-011.ui-mixed',
    'CP-020.ui-remove-line',
    'CP-070.ui-providencia', 'CP-070.ui-la-florida', 'CP-070.ui-vina-del-mar',
  ]],
  ['integracion/ui-integration', 'karate-ui', [
    'CP-035.ui-add', 'CP-036.ui-remove',
  ]],
  ['componentes/ui-server-rules', 'karate-api', [
    'CP-011.api-search-lower', 'CP-011.api-search-mixed',
    'CP-070.api-providencia', 'CP-070.api-la-florida', 'CP-070.api-vina-del-mar',
  ]],
  ['integracion/ui-server-persistence', 'karate-api', [
    'CP-035.api-add-favourite', 'CP-036.api-remove-favourite',
  ]],
];
const uiCases = groups.flatMap(([name, runtime, keys]) => keys.map(key => ({
  key, scenario: key, ids: [key.slice(0,6)], file: 'tests/entrega-v137/' + name + '.feature',
  source: 'tests/entrega-v137/' + name + '.feature', level: name.split('/')[0], classification: 'CP', runtime,
  criterionSource: 'Excel v1.37 / Diseño de casos / ' + key.slice(0,6),
  boundary: runtime === 'karate-ui' ? 'real React target/provider/router/api.js; owned controlled HTTP service' :
    name.startsWith('componentes') ? 'real API routes and repositories; persistence double' : 'real API/routes/repositories; disposable synthetic disk',
})));
module.exports = { uiCases };
