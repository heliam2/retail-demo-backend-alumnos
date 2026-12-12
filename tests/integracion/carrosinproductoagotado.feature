# ID: CP-HU01-011
# Caso: Verificar que no sea posible agregar productos agotados al carro mediante API.
@integracion
Feature: Rechazar productos agotados al agregarlos al carro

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

  Scenario: Agregar un producto agotado devuelve 409 y no modifica el carro

    # Precondición: localizar un producto del seed cuyo stock sea cero.
    Given path 'products'
    When method get
    Then status 200
    * def sinStock = function(producto) { return producto.stock == 0 }
    * def productosAgotados = karate.filter(response, sinStock)
    * assert productosAgotados.length > 0
    * def productoAgotado = productosAgotados[0]
    And match productoAgotado.stock == 0

    # Estado del carro antes del intento.
    Given path 'cart'
    When method get
    Then status 200
    And match response.items == []

    # ===== Paso 1: Invocar la API de agregar al carro para el producto agotado =====
    Given path 'cart/items'
    And request { productId: '#(productoAgotado.id)', quantity: 1 }
    When method post
    Then status 409
    And match response == { error: 'Stock insuficiente. Disponible: 0' }

    # Verificar que el rechazo no agregó el producto al carro.
    Given path 'cart'
    When method get
    Then status 200
    And match response.items == []