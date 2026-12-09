@ignore @report=false
Feature: Add a cart line through the actual API

  Scenario:
    Given url apiUrl
    And path 'cart', 'items'
    And header Authorization = authValue
    And request item
    When method post
    Then status 201
