@oficial-v137 @env=v137-local @parallel=false
Feature: Single-use coupon through the actual API

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  @CP-027
  Scenario: CP-027.second-use - Rechazar segundo uso de cupón único o campaña general
    * def f = qa.start('coupon-use')
    * eval qa.control('previous-coupon-use')
    * match qa.snapshot().orders contains deep [{ userId: 27, couponApplied: 'CP027-ONCE' }]

    Given url f.baseUrl
    And path 'orders', 'quote'
    And header Authorization = qa.auth(f.setupToken)
    And request {}
    When method post
    Then status 200
    And match response.discount == 0

    Given path 'orders', 'quote'
    And header Authorization = qa.auth(f.setupToken)
    And request { couponCode: 'CP027-ONCE' }
    When method post
    Then status 400
    And match response == { error: '#string' }
    And match response.discount == '#notpresent'
    * match qa.snapshot().liveOrderCount == 1

  @CP-027
  Scenario: CP-027.first-use - Permitir cupón activo a un cliente que aún no lo usó
    * def f = qa.start('coupon-use')
    * eval qa.control('previous-coupon-use')

    Given url f.baseUrl
    And path 'orders', 'quote'
    And header Authorization = qa.auth(f.otherSetupToken)
    And request { couponCode: 'CP027-ONCE' }
    When method post
    Then status 200
    And match response.discount == '#number'
    And assert response.discount > 0
    And match response.couponApplied == 'CP027-ONCE'
