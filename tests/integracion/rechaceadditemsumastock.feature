# ID: CP-HU06-017
# Caso: Verificar que se rechace agregar unidades cuando la suma supera el stock.
@integracion
Feature: Rechazar unidades que superan el stock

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

  Scenario: Agregar 3 unidades adicionales supera el stock y conserva la cantidad anterior

    * def p1Id = 8
    * def cantidadInicial = 3
    * def unidadesAdicionales = 3
    * def stockP1 = 5

    # ===== Preparación: P1 comienza con 3 unidades =====
    Given path 'cart/items'
    And request { productId: '#(p1Id)', quantity: '#(cantidadInicial)' }
    When method post
    Then status 201
    And match response.items == '#[1]'
    And match response.items[0].productId == p1Id
    And match response.items[0].quantity == cantidadInicial

    # ===== Paso 1: Agregar 3 unidades adicionales =====
    Given path 'cart/items'
    And request { productId: '#(p1Id)', quantity: '#(unidadesAdicionales)' }
    When method post
    Then status 409
    And match response.error == 'Stock insuficiente. Disponible: 5'

    # ===== Paso 2: Revisar el carro y confirmar que conserva 3 unidades =====
    Given path 'cart'
    When method get
    Then status 200
    And match response.items == '#[1]'
    And match response.items[0].productId == p1Id
    And match response.items[0].quantity == cantidadInicial

    # Verificar que el rechazo no modificó el stock.
    Given path 'products', p1Id
    When method get
    Then status 200
    And match response.stock == stockP1