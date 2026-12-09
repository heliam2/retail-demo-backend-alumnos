@oficial-v137 @env=v137-local @parallel=false
Feature: Customer authentication and profile through the actual API

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  @CP-006
  Scenario: CP-006.login - Autenticación exitosa de cliente
    * def f = qa.start('integration')
    * def loginTime = Date.UTC(2026, 0, 3, 9)
    * eval qa.clock(loginTime)
    * def session = qa.login(f)

    Given url f.baseUrl
    And path 'auth', 'me'
    And header Authorization = qa.auth(session)
    When method get
    Then status 200
    And match response contains { id: '#(f.customer.id)', email: '#(f.customer.email)', role: 'customer' }
    * match qa.claims(session) contains { id: '#(f.customer.id)', role: 'customer', iat: '#(loginTime / 1000)', exp: '#(loginTime / 1000 + 7200)' }

  @CP-049
  Scenario: CP-049.profile - Actualizar datos personales válidos
    * def f = qa.start('integration')
    * def session = qa.login(f)
    * def expected = karate.merge(f.updatedProfile, { id: f.customer.id, email: f.customer.email, role: 'customer' })

    Given url f.baseUrl
    And path 'auth', 'me'
    And header Authorization = qa.auth(session)
    And request f.updatedProfile
    When method put
    Then status 200

    Given path 'auth', 'me'
    And header Authorization = qa.auth(session)
    When method get
    Then status 200
    And match response contains expected
    * def saved = qa.snapshot().users.find(u => u.id === f.customer.id)
    * match saved contains expected

  @CP-052
  Scenario: CP-052.password - Cambiar contraseña por una nueva válida y distinta
    * def f = qa.start('integration')
    * def session = qa.login(f)
    * def newPassword = 'Changed20!'

    Given url f.baseUrl
    And path 'auth', 'password'
    And header Authorization = qa.auth(session)
    And request { currentPassword: '#(f.customer.password)', newPassword: '#(newPassword)' }
    When method put
    Then status 200
    And match response == { ok: true }

    * def newCredentials = { email: '#(f.customer.email)', password: '#(newPassword)' }
    * def newSession = qa.login(f, newCredentials)

    Given path 'auth', 'me'
    And header Authorization = qa.auth(newSession)
    When method get
    Then status 200
    * def profile = response

    Given path 'auth', 'login'
    And request { email: '#(f.customer.email)', password: '#(f.customer.password)' }
    When method post
    Then status 401
    * match profile.id == f.customer.id

  @CP-067
  Scenario: CP-067.expiry - Calcular vencimiento desde el inicio y no desde la actividad
    * def f = qa.start('integration')
    * def loginTime = Date.UTC(2026, 0, 3, 9)
    * eval qa.clock(loginTime)
    * def session = qa.login(f)
    * eval qa.clock(loginTime + 7199000)

    Given url f.baseUrl
    And path 'auth', 'me'
    And header Authorization = qa.auth(session)
    When method get
    Then status 200
    And match response.id == f.customer.id

    * eval qa.clock(loginTime + 7200000)
    Given path 'auth', 'me'
    And header Authorization = qa.auth(session)
    When method get
    Then status 401
