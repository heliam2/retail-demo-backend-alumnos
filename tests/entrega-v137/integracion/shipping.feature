@oficial-v137 @env=v137-local @parallel=false
Feature: Regional shipping quotation retains the delivery matrix expectations

  # Business oracle: CP-068/069 from the preserved despacho-regional.feature.
  # OpenAPI currently disagrees (4,990 for these communes): retain the discrepancy.
  # This is a quotation, not the final checkout shipping charge.
  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  Scenario Outline: <variant> - quote the sourced regional shipping cost without persisting changes
    * def f = qa.start('integration')
    * def destination = f.shipping['<destination>']
    Given url f.baseUrl
    And path 'products'
    When method get
    Then status 200
    And match response == '#[_ > 0]'
    * def productId = response[0].id
    * def before = qa.snapshot().stateSha

    Given path 'shipping', 'quote'
    And request { productId: '#(productId)', comuna: '#(destination.comuna)' }
    When method post
    Then status 200
    * match qa.snapshot().stateSha == before
    And match response contains { productId: '#(productId)', comuna: '#(destination.comuna)', cost: '#(destination.cost)' }

    @CP-068
    Examples:
      | variant            | destination |
      | CP-068.valparaiso  | valparaiso  |

    @CP-069
    Examples:
      | variant       | destination |
      | CP-069.temuco  | temuco      |
