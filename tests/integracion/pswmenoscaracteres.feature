# ID: CP-HU05-012
# Caso: Verificar rechazo de contraseña con longitud inferior a 6 caracteres.
@integracion
Feature: Registro rechazado por contraseña corta

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: Una contraseña de cinco caracteres no permite registrar la cuenta

    * def marca = '' + java.lang.System.currentTimeMillis()
    * def correoNuevo = 'password-corta-' + marca + '@demo.cl'

    # ===== Paso 1: Completar formulario =====
    # ===== Paso 2: Ingresar contraseña de 5 caracteres =====
    # ===== Paso 3: Enviar registro =====
    Given path 'auth/register'
    And request
    """
    {
      "email": "#(correoNuevo)",
      "password": "Ab123",
      "name": "Cliente Demo"
    }
    """
    When method post
    Then status 400
    And match response.error == 'password debe tener al menos 6 caracteres'

    # Verificar que el rechazo no haya creado la cuenta.
    Given path 'auth/login'
    And request { email: '#(correoNuevo)', password: 'Ab123' }
    When method post
    Then status 401
    And match response.error == 'Credenciales invalidas'