# ID: CP-HU05-018
# Caso: Verificar que las respuestas API solo expongan datos publicos.
@integracion
Feature: Respuestas API sin datos privados de usuario

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: Login y perfil no exponen contraseña ni hash

    # ===== Paso 1: Ejecutar login =====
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

    # ===== Paso 2: Revisar la respuesta entregada por la API =====
    And match response.user.email == usuarios.cliente.email
    And match response.user.role == 'customer'
    And match response.user.password == '#notpresent'
    And match response.user.hash == '#notpresent'

    Given path 'auth/me'
    When method get
    Then status 200
    And match response.email == usuarios.cliente.email
    And match response.role == 'customer'
    And match response.password == '#notpresent'
    And match response.hash == '#notpresent'