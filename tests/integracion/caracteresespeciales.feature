# ID: CP-HU02-014
# Caso: Verificar la robustez de la busqueda frente a caracteres especiales.
@integracion
Feature: Busqueda de productos con caracteres especiales

  Background:
    * url 'http://localhost:4000/api'

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: La busqueda con caracteres especiales devuelve una respuesta valida

    # ===== Paso 1: Ingresar el texto de busqueda =====
    * def textoBusqueda = '*@#$%^&'

    # ===== Paso 2: Ejecutar la consulta =====
    Given path 'products'
    And param search = textoBusqueda
    When method get
    Then status 200

    # El contrato define una lista de productos, que puede estar vacia.
    And match response == '#array'
    And match response == []

    # La aplicación permanece operativa después de la búsqueda.
    Given path 'health'
    When method get
    Then status 200
    And match response.status == 'ok'