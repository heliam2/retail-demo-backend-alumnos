# ID: CP-HU07-006
# Caso: Verificar que el envio sea gratis desde el umbral de $50.000.
@integracion
Feature: Envio gratis por encima del umbral configurado

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario Outline: El subtotal de <subtotal> recibe envio gratis

    # ===== Preparar un producto temporal con el subtotal solicitado =====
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
      "sku": "<sku>",
      "name": "Producto umbral envio",
      "description": "Producto temporal para validar el umbral de envio",
      "price": <subtotal>,
      "stock": 1,
      "category": "Pruebas",
      "imageUrl": ""
    }
    """
    When method post
    Then status 201
    * def productId = response.id
    * def stockInicial = response.stock
    And match stockInicial == 1

    # ===== Cotizar con el subtotal solicitado =====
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

    Given path 'orders/quote'
    And request {}
    When method post
    Then status 200
    And match response.subtotal == <subtotal>
    And match response.discount == 0
    And match response.couponApplied == null
    And match response.shipping == 0

    Examples:
      | subtotal | sku             |
      | 50000    | SKU-UMBRAL-50000 |
      | 50001    | SKU-UMBRAL-50001 |