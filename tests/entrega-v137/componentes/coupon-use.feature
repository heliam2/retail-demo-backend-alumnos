@oficial-v137 @env=v137-local @parallel=false
Feature: Actual quotation route with repository doubles

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  @CP-027
  Scenario: CP-027.component - Rechazar segundo uso sin aplicar otro descuento
    * def f = qa.start('coupon-component')

    Given url f.baseUrl
    And path 'orders', 'quote'
    And header Authorization = qa.auth(f.setupToken)
    And request {}
    When method post
    Then status 200
    And match response.discount == 0
    * def cartReads = qa.snapshot().cartReads
    * match cartReads contains [[27]]

    Given path 'orders', 'quote'
    And header Authorization = qa.auth(f.setupToken)
    And request { couponCode: 'UNICO10' }
    When method post
    Then status 400
    And match response == { error: '#string' }
