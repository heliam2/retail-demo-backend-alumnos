# ID: CP-HU05-020
# Caso: Verificar rechazo de credenciales inválidas.
@integracion
Feature: Rechazo de credenciales inválidas

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: Credenciales incorrectas generan HTTP 401 sin token

    # ===== Paso 1: Ingresar credenciales inválidas =====
    # ===== Paso 2: Intentar iniciar sesión =====
    Given path 'auth/login'
    And request
    """
    {
      "email": "#(usuarios.cliente.email)",
      "password": "Demo12345"
    }
    """
    When method post
    Then status 401
    And match response.error == 'Credenciales invalidas'
    And match response.token == '#notpresent'
    And match response.user == '#notpresent'