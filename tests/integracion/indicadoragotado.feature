# ID: CP-HU03-003
# Caso: Verificar que el indicador cambie a "Agotado" cuando una compra consume las ultimas unidades disponibles.
@integracion
Feature: El checkout descuenta las ultimas unidades de un producto

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

    Given path 'auth/login'
    And request { email: '#(usuarios.cliente.email)', password: '#(usuarios.cliente.password)' }
    When method post
    Then status 200
    * def token = response.token
    * def authHeader = 'Bearer ' + token
    * configure headers = { Authorization: '#(authHeader)' }

  Scenario: Comprar todas las unidades deja el producto sin stock

    * def productId = productos.caro.id

    # ===== Paso 1: Registrar el estado del producto antes de la compra =====
    Given path 'products', productId
    When method get
    Then status 200
    * def stockInicial = response.stock
    * assert stockInicial > 0

    # ===== Paso 2: Realizar una compra que agote completamente el stock =====
    Given path 'cart/items'
    And request { productId: '#(productId)', quantity: '#(stockInicial)' }
    When method post
    Then status 201

    Given path 'orders/checkout'
    And request {}
    When method post
    Then status 201

    # El checkout debe vaciar el carro.
    Given path 'cart'
    When method get
    Then status 200
    And match response.items == []

    # ===== Paso 3: Volver a consultar el producto =====
    Given path 'products', productId
    When method get
    Then status 200
    And match response.stock == 0

    # Intentar agregarlo nuevamente debe ser rechazado.
    Given path 'cart/items'
    And request { productId: '#(productId)', quantity: 1 }
    When method post
    Then status 409
    And match response.error == 'Stock insuficiente. Disponible: 0'

    # El rechazo no debe agregar el producto al carro.
    Given path 'cart'
    When method get
    Then status 200
    And match response.items == []