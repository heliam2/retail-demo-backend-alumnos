# ID: CP-HU09-009
# Caso: Verificar que un cliente no vea el pedido de otro cliente.
@integracion
Feature: Aislamiento de pedidos entre clientes

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: El cliente A recibe 403 al consultar el pedido del cliente B

    # ===== Preparar el pedido de B =====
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
    * def tokenB = response.token
    * def authHeaderB = 'Bearer ' + tokenB
    * configure headers = { Authorization: '#(authHeaderB)' }

    Given path 'cart/items'
    And request { productId: 8, quantity: 1 }
    When method post
    Then status 201

    Given path 'orders/checkout'
    And request {}
    When method post
    Then status 201
    * def pedidoBId = response.id
    And match response.userId == 2
    And match response.status == 'pagado'

    # ===== Paso 1: Con el token de A, consultar el pedido de B =====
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
    * def tokenA = response.token
    * def authHeaderA = 'Bearer ' + tokenA
    * configure headers = { Authorization: '#(authHeaderA)' }

    # ===== Paso 2: Enviar la petición a /orders/{pedidoBId} =====
    Given path 'orders', pedidoBId
    When method get
    Then status 403