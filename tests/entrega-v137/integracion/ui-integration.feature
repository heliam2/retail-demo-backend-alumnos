@karate-ui @env=v137-local @parallel=false
Feature: React views, real AuthProvider and api.js integrated across controlled HTTP

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  Scenario Outline: <variant> - optimistic favourite changes before HTTP completion and agrees with list
    * def f = qa.start('ui-integration', '<cp>')
    * configure driver = f.driver
    * driver f.uiUrl
    * waitFor("[data-testid='fixture-location']")
    * def ui = call read('file:tests/entrega-v137/support/observe-ui.js')
    * def favouriteInitialStateReady = ui.until("document.querySelector('[data-testid=toggle-wishlist-1]')?.getAttribute('aria-pressed') === '<before>'")
    * match favouriteInitialStateReady == true
    * qa.control('ui-action', { operation: 'arm', fail: false })
    * click("[data-testid='toggle-wishlist-1']")
    * def optimistic = ui.until("document.querySelector('[data-testid=toggle-wishlist-1]')?.getAttribute('aria-pressed') === '<after>' && document.querySelector('[data-testid=toggle-wishlist-1]')?.disabled === true")
    * def held = qa.snapshot().pending
    * qa.control('ui-action', { operation: 'release' })
    * def completed = ui.until("document.querySelector('[data-testid=toggle-wishlist-1]')?.disabled === false")
    * def heart = ui.attr('[data-testid="toggle-wishlist-1"]', 'aria-pressed')
    * click("[data-testid='nav-user-menu']")
    * click("a[href='/wishlist']")
    * def favouriteListReady = ui.until("document.querySelector('[data-testid=wishlist-item-2]') !== null")
    * match favouriteListReady == true
    * def actual = { optimistic: '#(optimistic)', held: '#(held)', completed: '#(completed)', heart: '#(heart)', items: '#(ui.count("[data-testid=wishlist-item-1]"))', witness: '#(ui.count("[data-testid=wishlist-item-2]"))' }
    * match actual == { optimistic: true, held: true, completed: true, heart: '<after>', items: <items>, witness: 1 }
    @CP-035
    Examples:
      | variant           | cp     | before | after | items |
      | CP-035.ui-add     | CP-035 | false  | true  | 1     |
    @CP-036
    Examples:
      | variant           | cp     | before | after | items |
      | CP-036.ui-remove  | CP-036 | true   | false | 0     |
