# ID: CP-HU06-009
# Caso: Verificar que un cliente no pueda ver ni modificar el carro de otro cliente.
@integracion
Feature: Aislamiento del carro entre usuarios

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: El cliente A no puede consultar ni modificar el carro del cliente B

    * def p1Id = 8

    # ===== Preparación: cliente B deja P1 con 2 unidades =====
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
    * def tokenB = response.token
    * def authHeaderB = 'Bearer ' + tokenB
    * configure headers = { Authorization: '#(authHeaderB)' }

    # Agregar P1 al carro de B para dejarlo con 2 unidades.
    Given path 'cart/items'
    And request { productId: '#(p1Id)', quantity: 2 }
    When method post
    Then status 201
    And match response.items == '#[1]'
    And match response.items[0].productId == p1Id
    And match response.items[0].quantity == 2

    # ===== Paso 1: Con el token de A, consultar GET /cart =====
    Given path 'auth/login'
    And request
    """
    {
      "email": "#(usuarios.admin.email)",
      "password": "#(usuarios.admin.password)"
    }
    """
    When method post
    Then status 200
    * def tokenA = response.token
    * def authHeaderA = 'Bearer ' + tokenA
    * configure headers = { Authorization: '#(authHeaderA)' }

    Given path 'cart'
    When method get
    Then status 200
    And match response.items == []

    # ===== Paso 2: A intenta cambiar P1 del carro de B =====
    Given path 'cart/items', p1Id
    And request { quantity: 5 }
    When method put
    Then status 404
    And match response.error == 'El producto no esta en el carro'

    # ===== Paso 3: A intenta eliminar P1 del carro de B =====
    Given path 'cart/items', p1Id
    When method delete
    Then status 404
    And match response.error == 'El producto no esta en el carro'

    # ===== Paso 4: Revisar el carro de B =====
    * configure headers = { Authorization: '#(authHeaderB)' }

    Given path 'cart'
    When method get
    Then status 200
    And match response.items == '#[1]'
    And match response.items[0].productId == p1Id
    And match response.items[0].quantity == 2