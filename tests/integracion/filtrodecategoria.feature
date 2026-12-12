# ID: CP-HU02-002
# Caso: Verificar que al usar solo el filtro de categoria, los resultados dependan de ese criterio.
@integracion
Feature: Filtrar el catalogo por categoria

  Background:
    * url 'http://localhost:4000/api'

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: Solo se muestran productos de la categoria seleccionada

    # ===== Paso 1: Ingresar al catalogo =====
    # ===== Paso 2: Aplicar unicamente el filtro de categoria =====
    Given path 'products'
    And param category = 'Calzado'
    When method get
    Then status 200

    # ===== Paso 3: Revisar los productos mostrados =====
    And match response == '#[_ > 0]'
    And match each response contains { category: 'Calzado' }