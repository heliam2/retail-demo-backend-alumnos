# ID: CP-HU11-002
# Caso: Verificar que la lectura publica de resenas no exponga datos privados del autor.
@integracion
Feature: Resenas publicas sin datos privados del autor

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: La consulta publica no expone credenciales ni datos privados

    # ===== Paso 1: Preparar una resena para P1 =====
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

    Given path 'reviews'
    And request
    """
    {
      "productId": 1,
      "rating": 5,
      "comment": "Resena publica de prueba"
    }
    """
    When method post
    Then status 201
    * def reviewId = response.id

    # ===== Paso 2: Revisar las resenas sin sesion =====
    * configure headers = {}
    Given path 'reviews/product/1'
    When method get
    Then status 200
    And match response.count == 1
    And match response.average == 5
    And match response.reviews == '#[1]'

    # Validacion estricta de los campos expuestos.
    And match response.reviews[0].id == reviewId
    And match response.reviews[0].productId == 1
    And match response.reviews[0].rating == 5
    And match response.reviews[0].comment == 'Resena publica de prueba'
    And match response.reviews[0].password == '#notpresent'
    And match response.reviews[0].token == '#notpresent'
    And match response.reviews[0].email == '#notpresent'
    And match response.reviews[0].hash == '#notpresent'

    # El autor no debe aparecer identificado con su correo electronico.
    And match response.reviews[0].userName != usuarios.cliente.email