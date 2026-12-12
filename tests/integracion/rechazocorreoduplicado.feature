# ID: CP-HU05-014
# Caso: Verificar rechazo de correo duplicado.
@integracion
Feature: Registro rechazado por correo duplicado

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: Un correo existente distingue mayúsculas y minúsculas

    # ===== Paso 1: Intentar registrar una cuenta con el mismo correo =====
    Given path 'auth/register'
    And request
    """
    {
      "email": "Cliente@Demo.CL",
      "password": "NuevaPassword123",
      "name": "Nombre Modificado"
    }
    """
    When method post
    Then status 409
    And match response.error == 'El email ya esta registrado'

    # ===== Paso 2: Confirmar que el usuario existente no fue modificado =====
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
    And match response.user.email == usuarios.cliente.email
    And match response.user.role == 'customer'

    # La contraseña nueva no debe haber reemplazado la contraseña original.
    Given path 'auth/login'
    And request
    """
    {
      "email": "#(usuarios.cliente.email)",
      "password": "NuevaPassword123"
    }
    """
    When method post
    Then status 401
    And match response.error == 'Credenciales invalidas'