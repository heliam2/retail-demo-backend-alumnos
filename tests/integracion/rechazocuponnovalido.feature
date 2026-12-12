# ID: CP-HU07-011
# Caso: Verificar que cada cupon no valido se rechace con su motivo.
@integracion
Feature: Rechazar cupones invalidos en la cotizacion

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

  Scenario Outline: <motivo> rechaza el cupon <codigo>

    # ===== Paso 1: Cotizar con cada cupon =====
    Given path 'cart/items'
    And request
    """
    {
      "productId": "#(productos.barato.id)",
      "quantity": 1
    }
    """
    When method post
    Then status 201

    Given path 'orders/quote'
    And request { couponCode: '<codigo>' }
    When method post
    Then status 400
    And match response.error == '<error>'

    # ===== Paso 2: Revisar el motivo y confirmar que no se aplica descuento =====
    Given path 'orders/quote'
    And request {}
    When method post
    Then status 200
    And match response.subtotal == productos.barato.precio
    And match response.discount == 0
    And match response.couponApplied == null

    Examples:
      | codigo        | motivo     | error                                             |
      | NO_EXISTE_123 | inexistente| Cupon no existe                                   |
      | INACTIVO      | inactivo   | Cupon inactivo                                    |
      | EXPIRADO      | vencido    | Cupon expirado                                    |
      | VERANO20      | bajo minimo| El monto minimo para este cupon es $30000         |