# ID: CP-HU08-007
# Caso: Verificar que la peticion de pago descarte campos no esperados.
@integracion
Feature: Campos no esperados descartados en el checkout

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

  Scenario: Los campos externos no modifican el estado ni el usuario del pedido

    * def p1Id = 8
    * def cantidadP1 = 1
    * def clienteId = 1
    * def usuarioExternoId = 2

    # ===== Paso 1: Preparar el carro =====
    Given path 'cart/items'
    And request { productId: '#(p1Id)', quantity: '#(cantidadP1)' }
    When method post
    Then status 201
    And match response.items == '#[1]'

    # ===== Paso 2: Enviar campos no esperados en el checkout =====
    Given path 'orders/checkout'
    And request
    """
    {
      "couponCode": null,
      "status": "entregado",
      "userId": "#(usuarioExternoId)"
    }
    """
    When method post
    Then status 201

    # El pedido conserva el estado y usuario definidos por el servidor.
    And match response.status == 'pagado'
    And match response.userId == clienteId
    And match response.userId != usuarioExternoId
    And match response.status != 'entregado'

    # ===== Paso 3: Confirmar el pedido creado =====
    * def orderId = response.id
    Given path 'orders', orderId
    When method get
    Then status 200
    And match response.status == 'pagado'
    And match response.userId == clienteId
    And match response.items == '#[1]'
    And match response.items[0].productId == p1Id

    # Confirmar el aislamiento del usuario externo.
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
    * def tokenAdmin = response.token
    * def authHeaderAdmin = 'Bearer ' + tokenAdmin
    * configure headers = { Authorization: '#(authHeaderAdmin)' }

    Given path 'admin', 'orders', orderId
    When method get
    Then status 200
    And match response.status == 'pagado'
    And match response.userId == clienteId