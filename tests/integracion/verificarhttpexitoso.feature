Feature: CP-HUG-004 Verificar códigos HTTP para respuestas exitosas

Background:

    * url 'http://localhost:4000/api'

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
    * configure headers = { Authorization: '#("Bearer " + token)' }

Scenario: Consulta exitosa devuelve HTTP 200

    Given path 'products'

    When method get

    Then status 200

Scenario: Creación exitosa devuelve HTTP 201

    Given path 'cart/items'

    And request
    """
    {
      "productId": 1,
      "quantity": 2
    }
    """

    When method post

    Then status 201

    * def itemId = response.id

Scenario: Eliminación de dirección devuelve HTTP 204

    # Crear dirección para tener algo que eliminar

    Given path 'addresses'

    And request
    """
    {
      "label": "Casa",
      "street": "Av. Principal 123",
      "city": "Valparaiso",
      "region": "Valparaiso",
      "isDefault": true
    }
    """

    When method post

    Then status 201

    * def addressId = response.id

    # Eliminar dirección creada

    Given path 'addresses', addressId

    When method delete

    Then status 204