@oficial-v137 @env=v137-local @parallel=false
Feature: Real authentication routes with a persistence double

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  @CP-002
  Scenario Outline: <variant> - Validar longitud del nombre
    * def f = qa.start('component')
    * def body = karate.merge(f.registrant, { name: 'N'.repeat(<length>) })
    * def registrationArgs = { f: '#(f)', payload: '#(body)', expectedStatus: <status> }
    * def checked = call read('file:tests/entrega-v137/support/assert-registration.feature') registrationArgs

    Examples:
      | variant            | length | status |
      | CP-002.name-1      | 1      | 400    |
      | CP-002.name-2      | 2      | 201    |
      | CP-002.name-50     | 50     | 201    |
      | CP-002.name-51     | 51     | 400    |

  @CP-003
  Scenario: CP-003.duplicate - Rechazar correo duplicado sin distinguir mayúsculas
    * def f = qa.start('component')
    * def body = karate.merge(f.registrant, { email: f.customer.email.toUpperCase() })
    * def registrationArgs = { f: '#(f)', payload: '#(body)', expectedStatus: 409 }
    * def checked = call read('file:tests/entrega-v137/support/assert-registration.feature') registrationArgs

  @CP-004
  Scenario Outline: <variant> - Validar formato del correo electrónico
    * def f = qa.start('component')
    * def body = karate.merge(f.registrant, { email: '<email>' })
    * def registrationArgs = { f: '#(f)', payload: '#(body)', expectedStatus: 400 }
    * def checked = call read('file:tests/entrega-v137/support/assert-registration.feature') registrationArgs

    Examples:
      | variant              | email              |
      | CP-004.no-at          | correo             |
      | CP-004.no-domain      | correo@            |
      | CP-004.no-local       | @example.test      |
      | CP-004.whitespace     | correo example.test |

  Scenario Outline: <variant> - Validar política de contraseña en registro
    * def f = qa.start('component')
    * def body = karate.merge(f.registrant, { password: '<password>' })
    * def registrationArgs = { f: '#(f)', payload: '#(body)', expectedStatus: <status> }
    * def checked = call read('file:tests/entrega-v137/support/assert-registration.feature') registrationArgs

    @CP-005
    Examples:
      | variant              | password | status |
      | CP-005.password-5     | Ab12!    | 400    |
      | CP-005.password-6     | Ab123!   | 201    |

    @CP-064
    Examples:
      | variant              | password      | status |
      | CP-064.password-11    | Ab12345678!   | 201    |
      | CP-064.password-12    | Ab123456789!  | 201    |
      | CP-064.password-13    | Ab1234567890! | 400    |

    @CP-065
    Examples:
      | variant                 | password | status |
      | CP-065.no-letters        | 123456!  | 400    |
      | CP-065.no-digits         | Abcdef!  | 400    |
      | CP-065.no-special        | Abc1234  | 400    |
      | CP-065.all-classes       | Ab1234!  | 201    |

  @CP-007
  Scenario: CP-007.generic-login-error - Rechazar credenciales incorrectas sin revelar existencia del correo
    * def f = qa.start('component')
    * def wrongPassword = 'Incorrect42!'

    Given url f.baseUrl
    And path 'auth', 'login'
    And request { email: '#(f.customer.email)', password: '#(wrongPassword)' }
    When method post
    * def wrong = { status: '#(responseStatus)', body: '#(response)' }

    Given path 'auth', 'login'
    And request { email: '#(f.registrant.email)', password: '#(wrongPassword)' }
    When method post
    Then status 401
    * match wrong.status == 401
    * match wrong.body == { error: '#string' }
    * assert /\S/.test(wrong.body.error)
    And match response == wrong.body

  @CP-050
  Scenario: CP-050.email-immutable - Rechazar el cambio de correo sin guardar cambios parciales
    * def f = qa.start('component')
    * def session = qa.login(f)
    * def edit = { f: '#(f)', session: '#(session)', payload: { name: '#(f.updatedProfile.name)', email: '#(f.registrant.email)' } }
    * def attempt = call read('file:tests/entrega-v137/support/observe-profile-update.feature') edit
    * match attempt.observation == { status: 400, profileStatus: 200, profileUnchanged: true, writes: 0 }

  @CP-051
  Scenario: CP-051.role-immutable - Rechazar el campo rol sin guardar cambios parciales
    * def f = qa.start('component')
    * def session = qa.login(f)
    * def alternateEdit = { f: '#(f)', session: '#(session)', payload: { name: '#(f.updatedProfile.name)', role: 'unassigned-qa-role' } }
    * def alternate = call read('file:tests/entrega-v137/support/observe-profile-update.feature') alternateEdit
    # The current valid role distinguishes rejection of the field from rejection of an unknown value.
    * def currentEdit = { f: '#(f)', session: '#(session)', payload: { name: '#(f.registrant.name)', role: '#(f.customer.role)' } }
    * def current = call read('file:tests/entrega-v137/support/observe-profile-update.feature') currentEdit
    * def outcomes = [alternate.observation, current.observation]
    * match each outcomes == { status: 400, profileStatus: 200, profileUnchanged: true, writes: 0 }

  Scenario Outline: <variant> - Validar cambio de contraseña y efectos sobre credenciales
    * def f = qa.start('component')
    * def session = qa.login(f)
    * def allowed = <allowed>
    * def newPassword = '<password>' === 'same' ? f.customer.password : '<password>'

    Given url f.baseUrl
    And path 'auth', 'password'
    And header Authorization = qa.auth(session)
    And request { currentPassword: '#(f.customer.password)', newPassword: '#(newPassword)' }
    When method put
    * def status = responseStatus
    * def observed = qa.snapshot()
    * def policyStatus = allowed ? status === 200 : status >= 400 && status < 500
    * def actual = { policyStatus: '#(policyStatus)', hashChanged: '#(observed.hashChanged)', writes: '#(observed.writes)' }
    * match actual == { policyStatus: true, hashChanged: '#(allowed)', writes: '#(Number(allowed))' }
    * def validCredentials = { email: '#(f.customer.email)', password: '#(allowed ? newPassword : f.customer.password)' }
    * def newSession = qa.login(f, validCredentials)

    @CP-053
    Examples:
      | variant                  | password | allowed |
      | CP-053.same-password     | same     | false   |

    @CP-054
    Examples:
      | variant                  | password      | allowed |
      | CP-054.password-5        | Ab12!         | false   |
      | CP-054.password-6        | Ab123!        | true    |
      | CP-054.password-12       | Ab123456789!  | true    |
      | CP-054.password-13       | Ab1234567890! | false   |
      | CP-054.no-letters        | 123456!       | false   |
      | CP-054.no-digits         | Abcdef!       | false   |
      | CP-054.no-special        | Abc1234       | false   |

  @CP-060
  Scenario: CP-060.generic-500 - Mostrar mensaje seguro ante error HTTP 500
    * def f = qa.start('component')
    * def fault = qa.control('fail-next-state')

    Given url f.baseUrl
    And path 'products', f.products.main.id
    When method get
    Then status 500
    * def contentTypes = karate.lowerCase(responseHeaders)['content-type']
    * assert contentTypes.some(v => /application\/json/.test(v))
    And match response == { error: 'Error interno del servidor' }
    * def String = Java.type('java.lang.String')
    * def raw = '' + new String(responseBytes, 'UTF-8')
    * assert raw.indexOf(fault.marker) === -1
