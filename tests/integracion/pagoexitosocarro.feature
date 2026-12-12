# ID: CP-HU08-005
# Caso: Verificar el pago exitoso de un carro valido.
@integracion
Feature: Pago exitoso de un carro valido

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

  Scenario: Pagar un carro valido descuenta el stock y crea el pedido pagado

    * def p1Id = 8
    * def cantidadP1 = 2

    # ===== Paso 1: Preparar el carro valido =====
    Given path 'cart'
    When method get
    Then status 200
    And match response.items == []

    Given path 'cart/items'
    And request { productId: '#(p1Id)', quantity: '#(cantidadP1)' }
    When method post
    Then status 201
    And match response.items == '#[1]'
    And match response.items[0].productId == p1Id
    And match response.items[0].quantity == cantidadP1

    # El stock permanece sin cambios antes de pagar.
    Given path 'products', p1Id
    When method get
    Then status 200
    * def stockInicial = response.stock
    And match stockInicial == 5

    # ===== Paso 2: Presionar Pagar =====
    Given path 'orders/quote'
    And request {}
    When method post
    Then status 200
    * def totalCotizado = response.total
    And match response.discount == 0
    And match response.couponApplied == null

    Given path 'orders/checkout'
    And request {}
    When method post
    Then status 201
    And match response.status == 'pagado'
    And match response.total == totalCotizado
    And match response.items == '#[1]'
    And match response.items[0].productId == p1Id
    And match response.items[0].quantity == cantidadP1
    * def orderId = response.id

    # ===== Revisión de respuesta y persistencia =====
    Given path 'products', p1Id
    When method get
    Then status 200
    And match response.stock == stockInicial - cantidadP1
    And match response.stock == 3

    Given path 'cart'
    When method get
    Then status 200
    And match response.items == []

    Given path 'orders', orderId
    When method get
    Then status 200
    And match response.status == 'pagado'
    And match response.total == totalCotizado
    And match response.items[0].productId == p1Id
    And match response.items[0].quantity == cantidadP1