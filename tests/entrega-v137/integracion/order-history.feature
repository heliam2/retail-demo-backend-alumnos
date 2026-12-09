@oficial-v137 @env=v137-local @parallel=false
Feature: Purchased catalogue data survives a later update

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  @CP-032
  Scenario: CP-032.own-order - Consultar detalle de pedido propio
    * def f = qa.start('integration', 'two')
    * def product = f.products.main
    * def session = qa.login(f)

    Given url f.baseUrl
    And path 'orders', 'checkout'
    And header Authorization = qa.auth(session)
    And request {}
    When method post
    Then status 201
    * def orderId = response.id

    * eval qa.product(product.id, f.updatedProduct)
    Given path 'products', product.id
    When method get
    Then status 200
    And match response contains f.updatedProduct

    Given path 'orders'
    And header Authorization = qa.auth(session)
    When method get
    Then status 200
    And match response == '#[1]'
    And match response[0] contains { id: '#(orderId)' }

    Given path 'orders', orderId
    And header Authorization = qa.auth(session)
    When method get
    Then status 200
    And match response contains { id: '#(orderId)', userId: '#(f.customer.id)' }
    And match response.items == '#[1]'
    And match response.items[0] contains { productId: '#(product.id)', name: '#(product.name)', unitPrice: '#(product.price)', quantity: 2 }
