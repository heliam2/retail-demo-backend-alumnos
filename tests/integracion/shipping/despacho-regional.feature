@integracion @despacho
Feature: Cotizacion de despacho segun region de destino

  # Business expectations: CP-068 and CP-069 in the supplied QA Retail matrix.
  # Technical interface: POST /api/shipping/quote in the teacher backend.
  # These scenarios do not create, update, or delete business data.

  Background:
    * url baseUrl
    Given path 'products'
    When method get
    Then status 200
    And match response == '#[_ > 0]'
    * def productId = response[0].id

  @CP-068 @humo
  Scenario: CP-068: Calcular envío gratuito para comunas de la Región de Valparaíso
    Given path 'shipping', 'quote'
    And request { productId: '#(productId)', comuna: 'Valparaíso' }
    When method post
    Then status 200
    And match response.productId == productId
    And match response.comuna == 'Valparaíso'
    And match response.cost == 0

  @CP-069
  Scenario: CP-069: Calcular envío de $5.000 fuera de la Región de Valparaíso
    Given path 'shipping', 'quote'
    And request { productId: '#(productId)', comuna: 'Temuco' }
    When method post
    Then status 200
    And match response.productId == productId
    And match response.comuna == 'Temuco'
    And match response.cost == 5000
