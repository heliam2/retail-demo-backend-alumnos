# ID: CP-HU08-008
# Caso: Verificar que un doble clic en «Pagar» cree un solo pedido.
@integracion
Feature: Doble checkout crea un solo pedido

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

    Given path 'auth/login'
    And request
    """
    {
      "email": "#(usuarios.cliente.email)",
      "password": "#(usuarios.cliente.password)"
    }
    """
    When method post
    Then status 200
    * def token = response.token
    * def authHeader = 'Bearer ' + token
    * configure headers = { Authorization: '#(authHeader)' }

  Scenario: El segundo checkout no crea ni modifica otro pedido

    * def p1Id = 8
    * def cantidadP1 = 2

    # ===== Preparación: P1 con 2 unidades =====
    Given path 'cart/items'
    And request { productId: '#(p1Id)', quantity: '#(cantidadP1)' }
    When method post
    Then status 201

    Given path 'products', p1Id
    When method get
    Then status 200
    * def stockInicial = response.stock
    And match stockInicial == 5

    # ===== Primer «Pagar» =====
    Given path 'orders/checkout'
    And request {}
    When method post
    Then status 201
    * def primerPedido = response
    And match primerPedido.status == 'pagado'
    And match primerPedido.items == '#[1]'
    And match primerPedido.items[0].productId == p1Id
    And match primerPedido.items[0].quantity == cantidadP1

    # ===== Segundo «Pagar» =====
    Given path 'orders/checkout'
    And request {}
    When method post
    Then status 400
    And match response.error == 'El carro esta vacio'

    # ===== Revisar stock: fue descontado una sola vez =====
    Given path 'products', p1Id
    When method get
    Then status 200
    And match response.stock == stockInicial - cantidadP1
    And match response.stock == 3

    # ===== Revisar carro: quedó vacío =====
    Given path 'cart'
    When method get
    Then status 200
    And match response.items == []

    # ===== Revisar historial: existe una sola orden =====
    Given path 'orders'
    When method get
    Then status 200
    And match response == '#[1]'
    And match response[0].id == primerPedido.id
    And match response[0].status == 'pagado'
    And match response[0].items[0].productId == p1Id
    And match response[0].items[0].quantity == cantidadP1