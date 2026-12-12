# ID: CP-HUG-018
# Caso: Verificar control de acceso a rutas administrativas
@integracion
Feature: Control de acceso de clientes a rutas administrativas

  Background:
    * url 'http://localhost:4000/api'

    Given path 'test/reset'
    When method post
    Then status 200

    Given path 'auth/login'
    And request
    """
    {
      "email": "cliente@demo.cl",
      "password": "Demo1234"
    }
    """
    When method post
    Then status 200

    * def token = response.token
    * configure headers = { Authorization: '#("Bearer " + token)' }

  Scenario: Un cliente autenticado no puede acceder a la administración

    # ===== Paso 1: Acceder directamente a la ruta administrativa =====
    Given path 'admin', 'orders'
    When method get
    Then status 403
    And match response.error == 'Requiere rol admin'