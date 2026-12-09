@ignore @report=false
Feature: Get the actual customer cart

  Scenario:
    Given url apiUrl
    And path 'cart'
    And header Authorization = authValue
    When method get
    Then status 200
    * def result = response
