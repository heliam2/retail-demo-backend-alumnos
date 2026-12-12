# ID: CP-HU05-003
# Caso: Verificar que el registro sea rechazado cuando la contraseña no es informada.
@integracion
Feature: Registro rechazado sin contraseña

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: No se crea una cuenta si la contraseña está vacía

    * def marca = '' + java.lang.System.currentTimeMillis()
    * def correoNuevo = 'sin-password-' + marca + '@demo.cl'

    # ===== Paso 1: Completar nombre =====
    # ===== Paso 2: Completar correo =====
    # ===== Paso 3: Dejar contraseña vacía =====
    # ===== Paso 4: Enviar registro =====
    Given path 'auth/register'
    And request
    """
    {
      "name": "Cliente Demo",
      "email": "#(correoNuevo)",
      "password": ""
    }
    """
    When method post
    Then status 400
    And match response.error == 'email, password y name son obligatorios'

    # Verificar que el rechazo no haya creado la cuenta.
    Given path 'auth/login'
    And request { email: '#(correoNuevo)', password: 'Demo1234' }
    When method post
    Then status 401
    And match response.error == 'Credenciales invalidas'