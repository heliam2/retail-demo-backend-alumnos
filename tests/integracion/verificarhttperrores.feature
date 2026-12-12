Feature: CP-HUG-005 Verificar códigos HTTP ante errores

Background:

    * url 'http://localhost:4000/api'

    # Reiniciar datos para garantizar consistencia
    Given path 'test/reset'
    When method post
    Then status 200

    # Login comprador
    Given path 'auth/login'
    And request
    """
    {
      "email": "cliente@demo.cl",
      "password": "Demo1234"
    }
    """
    When method post
    Then status 200

    * def token = response.token


Scenario: Datos inválidos devuelve HTTP 400

    Given path 'addresses'

    And header Authorization = 'Bearer ' + token

    And request
    """
    {
      "label": "",
      "street": "",
      "city": "",
      "region": ""
    }
    """

    When method post

    Then status 400

    And match response.error contains 'obligatorios'


Scenario: Usuario sin sesión devuelve HTTP 401

    Given path 'addresses'

    When method get

    Then status 401


Scenario: Usuario sin permisos devuelve HTTP 403

    # Login como cliente normal
    Given path 'products', 1

    And header Authorization = 'Bearer ' + token

    When method delete

    Then status 403


Scenario: Recurso inexistente devuelve HTTP 404

    Given path 'addresses', 999999

    And header Authorization = 'Bearer ' + token

    When method delete

    Then status 404

    And match response.error contains 'Direccion no encontrada'


Scenario: Conflicto de datos devuelve HTTP 409

    Given path 'cart/items'

    And header Authorization = 'Bearer ' + token

    And request
    """
    {
      "productId": 1,
      "quantity": 9999
    }
    """

    When method post

    Then status 409

    And match response.error contains 'Stock insuficiente'


Scenario: Error interno devuelve HTTP 500

    # Este escenario depende de que exista un endpoint preparado
    # para pruebas de error interno.

    Given path 'test/error500'

    When method get

    Then status 500