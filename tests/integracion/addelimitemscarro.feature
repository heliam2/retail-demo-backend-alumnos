# ID: CP-HU06-003
# Caso: Verificar que agregar, cambiar cantidades y eliminar items se refleje en el carro.
@integracion
Feature: Operaciones sobre el carro de compras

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

  Scenario: Agregar, modificar y eliminar productos mantiene el estado correcto del carro

    * def p1Id = 8
    * def p2Id = 17

    # ===== Paso 1: Agregar 2 unidades de P1 =====
    Given path 'cart/items'
    And request { productId: '#(p1Id)', quantity: 2 }
    When method post
    Then status 201
    * def itemP1 = karate.filter(response.items, function(item) { return item.productId == p1Id })[0]
    And match itemP1.quantity == 2

    # ===== Paso 2: Agregar 1 unidad de P2 =====
    Given path 'cart/items'
    And request { productId: '#(p2Id)', quantity: 1 }
    When method post
    Then status 201
    * def itemP1 = karate.filter(response.items, function(item) { return item.productId == p1Id })[0]
    * def itemP2 = karate.filter(response.items, function(item) { return item.productId == p2Id })[0]
    And match itemP1.quantity == 2
    And match itemP2.quantity == 1
    And match response.items == '#[2]'

    # ===== Paso 3: Cambiar la cantidad de P1 a 3 =====
    Given path 'cart/items', p1Id
    And request { quantity: 3 }
    When method put
    Then status 200
    * def itemP1 = karate.filter(response.items, function(item) { return item.productId == p1Id })[0]
    * def itemP2 = karate.filter(response.items, function(item) { return item.productId == p2Id })[0]
    And match itemP1.quantity == 3
    And match itemP2.quantity == 1

    # ===== Paso 4: Eliminar P2 del carro =====
    Given path 'cart/items', p2Id
    When method delete
    Then status 200
    And match response.items == '#[1]'
    And match response.items[0].productId == p1Id
    And match response.items[0].quantity == 3

    # ===== Paso 5: Verificar el estado persistido del carro =====
    Given path 'cart'
    When method get
    Then status 200
    And match response.items == '#[1]'
    And match response.items[0].productId == p1Id
    And match response.items[0].quantity == 3

    # Agregar o cambiar cantidades no debe descontar stock.
    Given path 'products', p1Id
    When method get
    Then status 200
    And match response.stock == 5

    Given path 'products', p2Id
    When method get
    Then status 200
    And match response.stock == 10