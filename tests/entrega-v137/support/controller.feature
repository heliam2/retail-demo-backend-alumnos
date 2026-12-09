@ignore @report=false
Feature: Private local fixture control

  Scenario:
    Given url controlUrl
    And path 'fixture'
    And header X-V137-Fixture = controlSecret
    And request payload
    When method post
    Then status 200
    * def result = response
