@oficial-v137 @env=v137-local @parallel=false
Feature: Review changes persisted by the actual API

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  @CP-044
  Scenario: CP-044.update - Actualizar reseña propia existente
    * def f = qa.start('integration', 'one')
    * def productId = f.products.main.id
    * def session = qa.login(f)

    Given url f.baseUrl
    And path 'orders', 'checkout'
    And header Authorization = qa.auth(session)
    And request {}
    When method post
    Then status 201

    Given path 'reviews'
    And header Authorization = qa.auth(session)
    And request { productId: '#(productId)', rating: 5, comment: 'Synthetic first review' }
    When method post
    Then status 201
    * def originalId = response.id

    * def update = { productId: '#(productId)', rating: 3, comment: 'Synthetic updated review' }
    Given path 'reviews'
    And header Authorization = qa.auth(session)
    And request update
    When method post
    Then status 200

    Given path 'reviews', 'product', productId
    When method get
    Then status 200
    And match response contains { count: 1, average: 3 }
    And match response.reviews == '#[1]'
    * def expected = karate.merge(update, { id: originalId, userId: f.customer.id })
    * match response.reviews[0] contains expected
    * def saved = qa.snapshot().reviews
    * match saved == '#[1]'
    * match saved[0] contains expected

  @CP-045
  Scenario: CP-045.delete-own - Eliminar reseña propia
    * def f = qa.start('integration', 'one')
    * def productId = f.products.main.id
    * def owner = qa.login(f)

    Given url f.baseUrl
    And path 'auth', 'register'
    And request f.registrant
    When method post
    Then status 201
    * def other = response.token
    * def otherId = response.user.id
    * eval qa.add(f, other, productId, 1)

    Given path 'orders', 'checkout'
    And header Authorization = qa.auth(owner)
    And request {}
    When method post
    Then status 201

    Given path 'orders', 'checkout'
    And header Authorization = qa.auth(other)
    And request {}
    When method post
    Then status 201

    Given path 'reviews'
    And header Authorization = qa.auth(owner)
    And request { productId: '#(productId)', rating: 2, comment: 'Synthetic review to remove' }
    When method post
    Then status 201
    * def ownReviewId = response.id

    * def retained = { productId: '#(productId)', rating: 5, comment: 'Synthetic review to retain' }
    Given path 'reviews'
    And header Authorization = qa.auth(other)
    And request retained
    When method post
    Then status 201
    * def otherItem = karate.merge(retained, { id: response.id, userId: otherId })
    * def ownItem = { id: '#(ownReviewId)', userId: '#(f.customer.id)', rating: 2 }

    Given path 'reviews', 'product', productId
    When method get
    Then status 200
    And match response contains { count: 2, average: 3.5 }
    And match response.reviews contains deep [ '#(ownItem)', '#(otherItem)' ]

    Given path 'reviews', ownReviewId
    And header Authorization = qa.auth(owner)
    When method delete
    Then status 204

    Given path 'reviews', 'product', productId
    When method get
    Then status 200
    And match response == { count: 1, average: 5, reviews: '#[1]' }
    And match response.reviews[0] contains otherItem
    * def saved = qa.snapshot().reviews
    * match saved == '#[1]'
    * match saved[0] contains otherItem
