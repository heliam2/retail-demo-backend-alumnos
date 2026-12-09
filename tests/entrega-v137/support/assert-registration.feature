@ignore @report=false
Feature: Registration response and persistence side effects

  Scenario:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * def initialCount = qa.snapshot().accounts
    * def accepted = expectedStatus === 201
    Given url f.baseUrl
    And path 'auth', 'register'
    And request payload
    When method post
    * def status = responseStatus
    * def received = response
    * def after = qa.snapshot()
    * def actual = { status: '#(status)', accountsAdded: '#(after.accounts - initialCount)', writes: '#(after.writes)' }
    * def expected = { status: '#(expectedStatus)', accountsAdded: '#(Number(accepted))', writes: '#(Number(accepted))' }
    * match actual == expected
    * def publicUser = accepted ? { email: received.user.email, name: received.user.name, role: received.user.role } : null
    * def expectedUser = accepted ? { email: payload.email, name: payload.name, role: 'customer' } : null
    * match publicUser == expectedUser
