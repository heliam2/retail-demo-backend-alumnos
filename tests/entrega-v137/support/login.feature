@ignore @report=false
Feature: Synthetic customer login

  Scenario:
    Given url apiUrl
    And path 'auth', 'login'
    And request { email: '#(credentials.email)', password: '#(credentials.password)' }
    When method post
    Then status 200
    * def session = response.token
