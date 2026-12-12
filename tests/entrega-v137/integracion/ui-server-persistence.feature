@karate-ui @env=v137-local @parallel=false
Feature: Real API, repositories and disposable disk complement integrated React views

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  @CP-035
  Scenario: CP-035.api-add-favourite - saved product persists while a witness remains
    * def f = qa.start('integration')
    * def token = qa.login(f)
    Given url f.baseUrl
    And path 'wishlist', 'items'
    And header Authorization = qa.auth(token)
    And request { productId: '#(f.products.second.id)' }
    When method post
    Then status 201
    Given path 'wishlist', 'items'
    And header Authorization = qa.auth(token)
    And request { productId: '#(f.products.main.id)' }
    When method post
    Then status 201
    Given path 'wishlist'
    And header Authorization = qa.auth(token)
    When method get
    Then status 200
    * match response.items.map(x => x.id) contains only [ '#(f.products.main.id)', '#(f.products.second.id)' ]
    * match qa.snapshot().wishlists['' + f.customer.id] contains only [ '#(f.products.main.id)', '#(f.products.second.id)' ]

  @CP-036
  Scenario: CP-036.api-remove-favourite - removing one saved product preserves the witness on disk
    * def f = qa.start('integration')
    * def token = qa.login(f)
    Given url f.baseUrl
    And path 'wishlist', 'items'
    And header Authorization = qa.auth(token)
    And request { productId: '#(f.products.second.id)' }
    When method post
    Then status 201
    Given path 'wishlist', 'items'
    And header Authorization = qa.auth(token)
    And request { productId: '#(f.products.main.id)' }
    When method post
    Then status 201
    Given path 'wishlist', 'items', f.products.main.id
    And header Authorization = qa.auth(token)
    When method delete
    Then status 200
    Given path 'wishlist'
    And header Authorization = qa.auth(token)
    When method get
    Then status 200
    * match response.items.map(x => x.id) == [ '#(f.products.second.id)' ]
    * match qa.snapshot().wishlists['' + f.customer.id] == [ '#(f.products.second.id)' ]
