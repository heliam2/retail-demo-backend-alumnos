@oficial-v137 @env=v137-local @parallel=false
Feature: Real cart and checkout routes with a persistence double

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  @CP-016
  Scenario: CP-016.sold-out - Impedir agregar producto agotado
    * def f = qa.start('component')
    * def session = qa.login(f)

    Given url f.baseUrl
    And path 'cart', 'items'
    And header Authorization = qa.auth(session)
    And request { productId: '#(f.products.soldOut.id)', quantity: 1 }
    When method post
    * def status = responseStatus
    * def cart = qa.cart(f, session)
    * def writes = qa.snapshot().writes
    * def actual = { status: '#(status)', items: '#(cart.items)', writes: '#(writes)' }
    * match actual == { status: 409, items: [], writes: 0 }

  Scenario Outline: <variant> - Validar cantidad del carro y preservar la línea al rechazar
    * def f = qa.start('component', 'cart-limit')
    * def session = qa.login(f)
    * def id = f.products.main.id
    * def quantity = <quantity>
    * def allowed = <allowed>

    Given url f.baseUrl
    And path 'cart', 'items', id
    And header Authorization = qa.auth(session)
    And request { quantity: '#(quantity)' }
    When method put
    * def status = responseStatus
    * def accepted = allowed ? status === 200 : status >= 400 && status < 500
    * def items = qa.cart(f, session).items.map(x => ({ productId: x.productId, quantity: x.quantity }))
    * def actual = { validStatus: '#(accepted)', items: '#(items)', writes: '#(qa.snapshot().writes)' }
    * match actual == { validStatus: true, items: [{ productId: '#(id)', quantity: '#(allowed ? quantity : 2)' }], writes: '#(Number(allowed))' }

    @CP-017
    Examples:
      | variant               | quantity | allowed |
      | CP-017.quantity-0     | 0        | false   |
      | CP-017.quantity-1     | 1        | true    |
      | CP-017.quantity-5     | 5        | true    |

    @CP-017 @CP-018
    Examples:
      | variant               | quantity | allowed |
      | CP-017.quantity-6     | 6        | false   |

  @CP-022
  Scenario: CP-022.empty - Impedir checkout con carro vacío
    * def f = qa.start('component')
    * def session = qa.login(f)

    Given url f.baseUrl
    And path 'orders', 'checkout'
    And header Authorization = qa.auth(session)
    And request {}
    When method post
    Then status 400

    Given path 'orders'
    And header Authorization = qa.auth(session)
    When method get
    Then status 200
    And match response == []
    * match qa.snapshot().writes == 0

  @CP-028
  Scenario: CP-028.half-up - Aplicar redondeo half-up en descuento e IVA
    * def f = qa.start('component', 'half-up')
    * def session = qa.login(f)

    Given url f.baseUrl
    And path 'orders', 'quote'
    And header Authorization = qa.auth(session)
    And request { couponCode: 'V137HALFUP10' }
    When method post
    Then status 200
    And match response contains { subtotal: 9945, discount: 995, couponApplied: 'V137HALFUP10', tax: 1701 }
