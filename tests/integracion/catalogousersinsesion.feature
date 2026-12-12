# ID: CP-HU01-008
# Caso: Verificar que el catalogo este disponible para usuarios sin sesion.
@integracion
Feature: Consultar el catalogo sin autenticacion

  Background:
    * url 'http://localhost:4000/api'

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: El catalogo responde para un usuario sin sesion

    # ===== Paso 1: Revisar la solicitud al backend al ingresar al catalogo =====
    # No se realiza login ni se configura un token.
    Given path 'products'
    When method get
    Then status 200
    And match response == '#[_ > 0]'
    And match each response contains
    """
    {
      id: '#number',
      sku: '#string',
      name: '#string',
      description: '#string',
      price: '#number',
      stock: '#number',
      category: '#string',
      imageUrl: '#string'
    }
    """