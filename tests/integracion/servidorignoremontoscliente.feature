# ID: CP-HU08-006
# Caso: Verificar que el servidor ignore los montos enviados por el cliente.
@integracion
Feature: Montos manipulados ignorados en el checkout

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: El checkout recalcula el total y rechaza el monto falso

    # Crear un producto temporal cuyo subtotal sea exactamente $30.000.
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

    Given path 'products'
    And request
    """
    {
      "sku": "SKU-MONTO-MANIPULADO",
      "name": "Producto monto manipulado",
      "description": "Producto temporal para validar el recalculo del checkout",
      "price": 30000,
      "stock": 1,
      "category": "Pruebas",
      "imageUrl": ""
    }
    """
    When method post
    Then status 201
    * def productId = response.id

    # ===== Paso 1: Preparar el carro como cliente =====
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
    * def tokenCliente = response.token
    * def authHeaderCliente = 'Bearer ' + tokenCliente
    * configure headers = { Authorization: '#(authHeaderCliente)' }

    Given path 'cart/items'
    And request { productId: '#(productId)', quantity: 1 }
    When method post
    Then status 201
    And match response.items == '#[1]'
    And match response.items[0].productId == productId
    And match response.items[0].quantity == 1

    # Obtener el subtotal y totales reales antes del pago.
    Given path 'orders/quote'
    And request {}
    When method post
    Then status 200
    * def subtotalServidor = response.subtotal
    * def descuentoServidor = response.discount
    * def ivaServidor = response.tax
    * def envioServidor = response.shipping
    * def totalServidor = response.total

    And match subtotalServidor == 30000
    And match descuentoServidor == 0
    And match ivaServidor == 6300
    And match envioServidor == 0
    And match totalServidor == 36300
    And match totalServidor != 1

    # ===== Paso 2: Enviar montos manipulados en el checkout =====
    Given path 'orders/checkout'
    And request
    """
    {
      "couponCode": null,
      "total": 1,
      "discount": 29999
    }
    """
    When method post
    Then status 201
    And match response.status == 'pagado'
    And match response.subtotal == subtotalServidor
    And match response.discount == descuentoServidor
    And match response.tax == ivaServidor
    And match response.shipping == envioServidor
    And match response.total == totalServidor
    And match response.total != 1
    And match response.discount != 29999

    # Verificar los efectos laterales y el pedido creado.
    Given path 'cart'
    When method get
    Then status 200
    And match response.items == []

    Given path 'products', productId
    When method get
    Then status 200
    And match response.stock == 0