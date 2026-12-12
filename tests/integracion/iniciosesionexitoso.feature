# ID: CP-HU05-019
# Caso: Verificar inicio de sesión exitoso.
@integracion
Feature: Inicio de sesión exitoso

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: Credenciales válidas generan token y datos públicos

    # ===== Paso 1: Ingresar credenciales =====
    # ===== Paso 2: Ejecutar inicio de sesión =====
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

    And match response.token == '#string'
    And match response.user.email == usuarios.cliente.email
    And match response.user.role == 'customer'

    And match response.user.password == '#notpresent'
    And match response.user.hash == '#notpresent'