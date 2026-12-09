@oficial-v137 @env=v137-local @parallel=false @technical-addresses
Feature: Address partial update persists without changing omitted fields

  # Technical regression, no CP ID: preserved Jest address-update baseline.
  # OpenAPI PUT /addresses/{id}: only supplied fields are applied.
  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  Scenario: TECH.address-update - address update persists the new street without changing the other fields
    * def f = qa.start('integration', 'address-edit')
    * def session = qa.login(f)
    * def expected = karate.merge(f.address, { street: f.updatedStreet })

    Given url f.baseUrl
    And path 'addresses', f.address.id
    And header Authorization = qa.auth(session)
    And request { street: '#(f.updatedStreet)' }
    When method put
    Then status 200
    And match response == expected
    * def persisted = qa.snapshot().addresses[f.customer.id]
    * match persisted == '#[1]'
    * match persisted[0] == expected
