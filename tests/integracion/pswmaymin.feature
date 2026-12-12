# ID: CP-HU05-006
# Caso: Verificar que la autenticación considere mayúsculas y minúsculas en la contraseña.
@integracion
Feature: Validar sensibilidad a mayúsculas y minúsculas en contraseña

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: Una contraseña con mayúsculas distintas no inicia sesión

    # ===== Paso 1: Abrir login =====
    # ===== Paso 2: Ingresar credenciales =====
    # ===== Paso 3: Intentar iniciar sesión =====
    Given path 'auth/login'
    And request
    """
    {
      "email": "#(usuarios.cliente.email)",
      "password": "demo1234"
    }
    """
    When method post
    Then status 401
    And match response.error == 'Credenciales invalidas'
    And match response.token == '#notpresent'