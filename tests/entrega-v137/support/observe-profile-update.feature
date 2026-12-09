@ignore @report=false
Feature: Observe profile updates without discarding state evidence on an unexpected status

  Scenario:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    Given url f.baseUrl
    And path 'auth', 'me'
    And header Authorization = qa.auth(session)
    When method get
    Then status 200
    And match response contains { id: '#(f.customer.id)', name: '#string', email: '#string', role: '#string' }
    * def originalProfile = response
    * assert payload.name.trim().length > 0 && payload.name !== originalProfile.name
    * def writesBefore = qa.snapshot().writes

    Given path 'auth', 'me'
    And header Authorization = qa.auth(session)
    And request payload
    When method put
    * def updateStatus = responseStatus

    Given path 'auth', 'me'
    And header Authorization = qa.auth(session)
    When method get
    * def observation = { status: '#(updateStatus)', profileStatus: '#(responseStatus)', profileUnchanged: '#(karate.match(response, originalProfile).pass)', writes: '#(qa.snapshot().writes - writesBefore)' }
