@oficial-v137 @env=v137-local @parallel=false
Feature: Coupon quotations with actual storage

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  @CP-024
  Scenario: CP-024.valid - Aplicar cupón válido
    * def f = qa.start('coupon-quote', 'empty', { subtotal: 20000, active: true, valid: true })
    * def before = qa.snapshot().diskSha

    Given url f.baseUrl
    And path 'orders', 'quote'
    And header Authorization = qa.auth(f.setupToken)
    And request { couponCode: 'QUOTE10' }
    When method post
    * match qa.snapshot().diskSha == before
    Then status 200
    And match response contains { subtotal: 20000, couponApplied: 'QUOTE10', discount: 2000, tax: 3780 }
    And assert Number.isInteger(response.shipping)
    And match response.total == 21780 + response.shipping

  @CP-025
  Scenario: CP-025.minimum - Aceptar subtotal exactamente igual al mínimo del cupón
    * def f = qa.start('coupon-quote', 'empty', { subtotal: 10000, active: true, valid: true })
    * def before = qa.snapshot().diskSha

    Given url f.baseUrl
    And path 'orders', 'quote'
    And header Authorization = qa.auth(f.setupToken)
    And request { couponCode: 'QUOTE10' }
    When method post
    * match qa.snapshot().diskSha == before
    Then status 200
    And match response contains { subtotal: 10000, couponApplied: 'QUOTE10', discount: 1000 }

  @CP-026
  Scenario Outline: <variant> - Evaluar combinaciones de condiciones de cupón
    * def input = { subtotal: <subtotal>, active: <active>, valid: <valid> }
    * def f = qa.start('coupon-quote', 'empty', input)
    * def before = qa.snapshot().diskSha
    * def expectedStatus = <expected>

    Given url f.baseUrl
    And path 'orders', 'quote'
    And header Authorization = qa.auth(f.setupToken)
    And request { couponCode: 'QUOTE10' }
    When method post
    * match qa.snapshot().diskSha == before
    * match responseStatus == expectedStatus
    * def actual = expectedStatus === 200 ? { couponApplied: response.couponApplied, discount: response.discount } : response
    * def expectedBody = expectedStatus === 200 ? { couponApplied: 'QUOTE10', discount: 2000 } : { error: '#string' }
    * match actual == expectedBody
    * assert expectedStatus === 200 || /\S/.test(response.error)

    Examples:
      | variant                           | active | valid | subtotal | expected |
      | CP-026.active-valid-enough         | true   | true  | 20000    | 200      |
      | CP-026.active-valid-low            | true   | true  | 9999     | 400      |
      | CP-026.active-expired-enough       | true   | false | 20000    | 400      |
      | CP-026.active-expired-low          | true   | false | 9999     | 400      |
      | CP-026.inactive-valid-enough       | false  | true  | 20000    | 400      |
      | CP-026.inactive-valid-low          | false  | true  | 9999     | 400      |
      | CP-026.inactive-expired-enough     | false  | false | 20000    | 400      |
      | CP-026.inactive-expired-low        | false  | false | 9999     | 400      |
      | CP-026.missing                    | null   | true  | 20000    | 400      |
