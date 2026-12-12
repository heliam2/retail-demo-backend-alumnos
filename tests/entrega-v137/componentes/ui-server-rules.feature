@karate-ui @env=v137-local @parallel=false
Feature: Real server rules paired with UI component presentation, persistence doubled

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  @CP-011
  Scenario Outline: <variant> - catalogue route and repository enforce partial case-insensitive search
    * def f = qa.start('component')
    Given url f.baseUrl
    And path 'products'
    And param search = '<query>'
    When method get
    Then status 200
    * match response.map(x => x.id) == [ '#(f.products.main.id)' ]
    Examples:
      | variant                  | query |
      | CP-011.api-search-lower   | back  |
      | CP-011.api-search-mixed   | BaCk  |

  @CP-070
  Scenario Outline: <variant> - real shipping rule retains fifteen-day Excel expectation
    * def f = qa.start('component')
    Given url f.baseUrl
    And path 'shipping', 'quote'
    And request { productId: '#(f.products.main.id)', comuna: '<comuna>' }
    When method post
    Then status 200
    * match response.etaLabel == '#regex (?i).*\\b15\\s+d[ií]as\\b.*'
    Examples:
      | variant                  | comuna       |
      | CP-070.api-providencia    | Providencia  |
      | CP-070.api-la-florida     | La Florida   |
      | CP-070.api-vina-del-mar   | Viña del Mar |
