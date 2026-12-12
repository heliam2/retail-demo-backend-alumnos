# ID: CP-HU05-017
# Caso: Verificar almacenamiento seguro de contraseñas.
@integracion
Feature: Contraseña cifrada al registrar un usuario

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: El registro almacena el hash bcrypt sin guardar texto plano

    # ===== Paso 1: Registrar usuario =====
    * def marca = '' + java.lang.System.currentTimeMillis()
    * def correoNuevo = 'bcrypt-' + marca + '@demo.cl'
    * def nombreNuevo = 'Usuario Bcrypt'
    * def claveNueva = 'Demo1234'

    Given path 'auth/register'
    And request
    """
    {
      "email": "#(correoNuevo)",
      "password": "#(claveNueva)",
      "name": "#(nombreNuevo)"
    }
    """
    When method post
    Then status 201
    And match response.user.email == correoNuevo
    And match response.user.role == 'customer'

    # ===== Paso 2: Revisar el almacenamiento en data.json =====
    * def estado = read('../../data.json')
    * def coincide = function(usuario) { return usuario.email == correoNuevo }
    * def usuarios = karate.filter(estado.users, coincide)
    * assert usuarios.length == 1

    * def usuarioRegistrado = usuarios[0]
    And match usuarioRegistrado.password == '#string'
    And match usuarioRegistrado.password !contains claveNueva
    * assert usuarioRegistrado.password.startsWith('$2')

    # Confirmar que el hash corresponde a la clave registrada.
    Given path 'auth/login'
    And request { email: '#(correoNuevo)', password: '#(claveNueva)' }
    When method post
    Then status 200
    And match response.user.email == correoNuevo