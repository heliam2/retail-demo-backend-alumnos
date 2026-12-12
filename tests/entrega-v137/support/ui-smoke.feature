@technical-ui-smoke @env=v137-local @parallel=false
Feature: Owned Chrome CDP and real React component transport smoke

  Scenario: TECH.ui-smoke - a real ProductTile renders known fixture values without a full Home journey
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }
    * def f = qa.start('ui-smoke', 'CP-010')
    * configure driver = f.driver
    * driver f.uiUrl
    * def ui = call read('file:tests/entrega-v137/support/observe-ui.js')
    * def mounted = ui.until("window.__qaMount?.phase === 'mounted'")
    * def mountState = script("({ phase: window.__qaMount?.phase || 'missing', code: window.__qaMount?.code || null, rootChildren: document.querySelector('#root')?.children.length || 0, overlay: Boolean(document.querySelector('vite-error-overlay')) })")
    * qa.control('ui-action', { operation: 'mount-probe', value: mountState })
    * def behaviorProbe = call read('file:tests/entrega-v137/support/observe-smoke.js')
    * qa.control('ui-action', { operation: 'behavior-probe', value: behaviorProbe })
    * match mountState contains { phase: 'mounted', code: null, rootChildren: '#? _ > 0', overlay: false }
    * match text("[data-testid='product-card-1']") contains 'Synthetic component smoke'
    * match text("[data-testid='product-card-1'] [data-testid='product-price']") == '$18.990'
