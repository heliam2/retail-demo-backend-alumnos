# ID: CP-HU06-016
# Caso: Verificar que se acepte agregar unidades mientras la suma no supere el stock.
@integracion
Feature: Agregar unidades hasta el limite del stock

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

  Scenario: Agregar unidades alcanza el stock sin superarlo

    * def p1Id = 8
    * def cantidadInicial = 3
    * def unidadesAdicionales = 2
    * def stockEsperado = 5

    # ===== Preparacion: P1 empieza con 3 unidades =====
    Given path 'cart/items'
    And request { productId: '#(p1Id)', quantity: '#(cantidadInicial)' }
    When method post
    Then status 201
    And match response.items == '#[1]'
    And match response.items[0].productId == p1Id
    And match response.items[0].quantity == cantidadInicial

    # ===== Paso 1: Agregar 2 unidades adicionales de P1 =====
    Given path 'cart/items'
    And request { productId: '#(p1Id)', quantity: '#(unidadesAdicionales)' }
    When method post
    Then status 201
    And match response.items == '#[1]'
    And match response.items[0].productId == p1Id
    And match response.items[0].quantity == stockEsperado

    # ===== Paso 2: Revisar el carro =====
    Given path 'cart'
    When method get
    Then status 200
    And match response.items == '#[1]'
    And match response.items[0].productId == p1Id
    And match response.items[0].quantity == stockEsperado

    # Agregar unidades no debe descontar el stock del producto.
    Given path 'products', p1Id
    When method get
    Then status 200
    And match response.stock == stockEsperado