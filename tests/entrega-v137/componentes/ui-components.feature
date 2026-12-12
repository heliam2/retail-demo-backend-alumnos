@karate-ui @env=v137-local @parallel=false
Feature: Excel component criteria against real React targets and controlled HTTP boundary

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  @CP-010
  Scenario: CP-010.ui-catalogue - Home renders product names, CLP prices and availability
    * def f = qa.start('ui-component', 'CP-010')
    * configure driver = f.driver
    * driver f.uiUrl
    * waitFor("[data-testid='fixture-location']")
    * def ui = call read('file:tests/entrega-v137/support/observe-ui.js')
    * def ready = ui.until("document.querySelectorAll('[data-testid^=product-card-]').length === 3")
    * match ready == true
    * match text("[data-testid='product-card-1']") contains 'Sandalias de prueba'
    * match text("[data-testid='product-card-2']") contains 'Zapatillas de prueba'
    * match ui.text('[data-testid="product-card-1"] [data-testid="product-price"]') == '$18.990'
    * match ui.text('[data-testid="product-card-2"] [data-testid="product-price"]') == '$45.990'
    * match ui.text('[data-testid="product-card-1"] [data-testid="stock-badge"]') == 'Disponible'
    * match ui.text('[data-testid="product-card-2"] [data-testid="stock-badge"]') == 'Disponible'

  @CP-011
  Scenario Outline: <variant> - search route assembly retains partial case-insensitive criterion
    * def f = qa.start('ui-component', 'CP-011')
    * configure driver = f.driver
    * driver f.uiUrl
    * waitFor("[data-testid='fixture-location']")
    * def ui = call read('file:tests/entrega-v137/support/observe-ui.js')
    * def searchProductReady = ui.until("document.querySelector('[data-testid=product-card-1]') !== null")
    * match searchProductReady == true
    * input("[data-testid='search-input']", '<query>')
    * input("[data-testid='search-input']", Key.ENTER)
    * def found = ui.until("document.querySelector('[data-testid=search-summary]') !== null")
    * def requested = qa.snapshot().requests.some(x => x.search === '<query>')
    * def actual = { resultsVisible: '#(found)', matching: '#(ui.count("[data-testid=product-card-1]"))', other: '#(ui.count("[data-testid=product-card-2]"))', requested: '#(requested)' }
    * match actual == { resultsVisible: true, matching: 1, other: 0, requested: true }
    Examples:
      | variant              | query  |
      | CP-011.ui-lower      | sandal |
      | CP-011.ui-mixed      | SaNdAl |

  @CP-020
  Scenario: CP-020.ui-remove-line - real Cart removes only the chosen line and updates header
    * def f = qa.start('ui-component', 'CP-020')
    * configure driver = f.driver
    * driver f.uiUrl
    * waitFor("[data-testid='fixture-location']")
    * def ui = call read('file:tests/entrega-v137/support/observe-ui.js')
    * def cartLinesReady = ui.until("document.querySelectorAll('[data-testid^=cart-row-]').length === 2 && document.querySelector('[data-testid=cart-count]')?.textContent.trim() === '3'")
    * match cartLinesReady == true
    * click("[data-testid='remove-item-1']")
    * def removed = ui.until("document.querySelector('[data-testid=cart-row-1]') === null")
    * def updated = ui.until("document.querySelector('[data-testid=cart-count]')?.textContent.trim() === '2'")
    * def actual = { removed: '#(removed)', witness: '#(ui.value("[data-testid=qty-input-2]"))', counter: '#(ui.text("[data-testid=cart-count]"))', updated: '#(updated)' }
    * match actual == { removed: true, witness: '2', counter: '2', updated: true }

  @CP-070
  Scenario Outline: <variant> - real shipping presentation displays the sourced fifteen-day quote
    # This double only proves presentation; paired API variants exercise the real delivery rule.
    * def f = qa.start('ui-component', 'CP-070')
    * configure driver = f.driver
    * driver f.uiUrl
    * waitFor("[data-testid='fixture-location']")
    * def ui = call read('file:tests/entrega-v137/support/observe-ui.js')
    * def shippingInputReady = ui.until("document.querySelector('[data-testid=shipping-comuna-input]') !== null")
    * match shippingInputReady == true
    * input("[data-testid='shipping-comuna-input']", '<comuna>')
    * click("[data-testid='shipping-quote-btn']")
    * def shippingQuoteReady = ui.until("document.querySelector('[data-testid=shipping-result]')?.textContent.includes('15 días') === true")
    * match shippingQuoteReady == true
    Examples:
      | variant              | comuna     |
      | CP-070.ui-providencia | Providencia |
      | CP-070.ui-la-florida | La Florida |
      | CP-070.ui-vina-del-mar | Viña del Mar |
