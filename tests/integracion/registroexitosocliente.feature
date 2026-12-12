# ID: CP-HU05-011
# Caso: Verificar el registro exitoso de un cliente.
@integracion
Feature: Registro exitoso de un cliente

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: Se registra correctamente un cliente nuevo

    # ===== Paso 1: Completar formulario =====
    * def marca = '' + java.lang.System.currentTimeMillis() + '-' + Math.floor(Math.random() * 10000)
    * def correoNuevo = 'registro-' + marca + '@demo.cl'

    # ===== Paso 2: Enviar registro =====
    Given path 'auth/register'
    And request
    """
    {
      "email": "#(correoNuevo)",
      "password": "Demo1234",
      "name": "Cliente Integracion"
    }
    """
    When method post
    Then status 201

    And match response.token == '#string'
    And match response.user.email == correoNuevo
    And match response.user.name == 'Cliente Integracion'
    And match response.user.role == 'customer'

    # Confirmar que la cuenta creada puede autenticarse.
    Given path 'auth/login'
    And request { email: '#(correoNuevo)', password: 'Demo1234' }
    When method post
    Then status 200
    And match response.token == '#string'
    And match response.user.role == 'customer'