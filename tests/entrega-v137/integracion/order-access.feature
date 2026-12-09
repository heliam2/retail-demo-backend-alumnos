@oficial-v137 @env=v137-local @parallel=false
Feature: Order detail access is limited to its authenticated owner

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  @CP-033
  Scenario: CP-033.other-order - Denegar consulta de pedido perteneciente a otro cliente
    # Matrix v1.37, Design of cases row 34: HTTP 403 or 404, without order data.
    # Both accounts and the known order belong to this disposable local fixture.
    * def f = qa.start('integration')
    * def otherSession = qa.login(f)

    Given url f.baseUrl
    And path 'auth', 'me'
    And header Authorization = qa.auth(otherSession)
    When method get
    Then status 200
    And match response contains { id: '#(f.customer.id)', role: 'customer' }

    Given path 'auth', 'register'
    And request f.registrant
    When method post
    Then status 201
    And match response.user contains { id: '#number', role: 'customer' }
    * def ownerId = response.user.id
    * match ownerId != f.customer.id
    * def ownerSession = qa.login(f, f.registrant)
    * eval qa.add(f, ownerSession, f.products.main.id, 1)

    Given path 'orders', 'checkout'
    And header Authorization = qa.auth(ownerSession)
    And request {}
    When method post
    Then status 201
    And match response contains { id: '#number', userId: '#(ownerId)', status: 'pagado' }
    * def orderId = response.id
    * def persisted = qa.snapshot()
    * match persisted.orders contains deep [{ id: '#(orderId)', userId: '#(ownerId)' }]

    # Positive control: this exact persisted order exists and its owner can read it.
    Given path 'orders', orderId
    And header Authorization = qa.auth(ownerSession)
    When method get
    Then status 200
    And match response contains { id: '#(orderId)', userId: '#(ownerId)' }
    And match response.items == '#[1]'
    And match response.items[0] contains { productId: '#(f.products.main.id)', quantity: 1 }
    * def beforeRead = qa.snapshot().stateSha

    Given path 'orders', orderId
    And header Authorization = qa.auth(otherSession)
    When method get
    * match qa.snapshot().stateSha == beforeRead
    # A successful own-order control prevents a false green from an unknown ID.
    * match responseStatus == '#? _ == 403 || _ == 404'
    And match response == { error: '#string' }
    * assert /\S/.test(response.error)
