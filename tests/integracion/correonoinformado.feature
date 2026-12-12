# ID: CP-HU05-002
# Caso: Verificar que el registro sea rechazado cuando el correo electronico no es informado.
@integracion
Feature: Registro rechazado sin correo electronico

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: No se crea una cuenta si el correo esta vacio

    # ===== Paso 1: Completar nombre =====
    # ===== Paso 2: Completar contraseña =====
    # ===== Paso 3: Dejar correo vacio =====
    # ===== Paso 4: Enviar registro =====
    Given path 'auth/register'
    And request
    """
    {
      "email": "",
      "password": "Demo1234",
      "name": "Cliente Demo"
    }
    """
    When method post
    Then status 400
    And match response.error == 'email, password y name son obligatorios'

    # Verificar que no se pueda iniciar sesión sin correo.
    Given path 'auth/login'
    And request { email: '', password: 'Demo1234' }
    When method post
    Then status 400
    And match response.error == 'email y password son obligatorios'