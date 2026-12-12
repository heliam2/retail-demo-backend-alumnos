# ID: CP-HU05-001
# Caso: Verificar que el registro sea rechazado cuando el nombre no es informado.
@integracion
Feature: Registro rechazado sin nombre

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: No se crea una cuenta si el nombre esta vacio

    * def marca = '' + java.lang.System.currentTimeMillis()
    * def correoNuevo = 'sin-nombre-' + marca + '@demo.cl'

    # ===== Paso 1: Ingresar correo valido =====
    # ===== Paso 2: Ingresar contraseña valida =====
    # ===== Paso 3: Dejar vacio el campo nombre =====
    # ===== Paso 4: Enviar registro =====
    Given path 'auth/register'
    And request
    """
    {
      "email": "#(correoNuevo)",
      "password": "Demo1234",
      "name": ""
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