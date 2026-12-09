@oficial-v137 @env=v137-local @parallel=false
Feature: Cart and order quotation with actual storage

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  @CP-019
  Scenario: CP-019.combine - Actualizar ítem existente al agregar el mismo producto
    * def f = qa.start('integration')
    * def productId = f.products.main.id
    * def session = qa.login(f)
    * eval qa.add(f, session, productId, 2)
    * eval qa.add(f, session, productId, 1)
    * def expected = [{ productId: '#(productId)', quantity: 3 }]
    * def actual = qa.cart(f, session).items.map(x => ({ productId: x.productId, quantity: x.quantity }))
    * match actual == expected
    * match qa.snapshot().carts[f.customer.id] == expected

  @CP-021
  Scenario: CP-021.relogin - Conservar carro entre sesiones
    * def f = qa.start('integration')
    * eval qa.clock(f.clock)
    * def previous = qa.login(f)
    * def main = f.products.main.id
    * def second = f.products.second.id
    * eval qa.add(f, previous, main, 1)
    * eval qa.add(f, previous, second, 2)

    Given url f.baseUrl
    And path 'cart', 'items', main
    And header Authorization = qa.auth(previous)
    And request { quantity: 4 }
    When method put
    Then status 200

    * def expected = [{ productId: '#(main)', quantity: 4 }, { productId: '#(second)', quantity: 2 }]
    * match qa.snapshot().carts[f.customer.id] == expected
    * eval qa.clock(f.clock + 1000)
    * def current = qa.login(f)
    * match current != previous
    * def actual = qa.cart(f, current).items.map(x => ({ productId: x.productId, quantity: x.quantity }))
    * match actual == expected

  @CP-023
  Scenario: CP-023.quote - Cotizar pedido sin cupón con tres productos
    * def f = qa.start('integration')
    * def session = qa.login(f)
    * eval qa.add(f, session, f.products.main.id, 1)
    * eval qa.add(f, session, f.products.second.id, 2)
    * eval qa.add(f, session, f.products.third.id, 2)
    * def before = qa.cart(f, session)
    * def persistedCart = qa.snapshot().carts[f.customer.id]

    Given url f.baseUrl
    And path 'orders', 'quote'
    And header Authorization = qa.auth(session)
    And request {}
    When method post
    Then status 200
    And match response contains { subtotal: 29600, discount: 0, couponApplied: null, tax: 5624 }
    # This endpoint accepts no destination. Check inclusion, not a regional fee.
    And assert Number.isSafeInteger(response.shipping) && response.shipping >= 0
    And match response.total == 35224 + response.shipping
    * match qa.cart(f, session) == before
    * match qa.snapshot().carts[f.customer.id] == persistedCart

  @CP-030
  Scenario: CP-030.stock-drop - Rechazar checkout si el stock disminuyó después de cotizar
    * def f = qa.start('integration')
    * def session = qa.login(f)
    * def first = f.products.main.id
    * def second = f.products.second.id
    * eval qa.add(f, session, first, 1)
    * eval qa.add(f, session, second, 2)

    Given url f.baseUrl
    And path 'orders', 'quote'
    And header Authorization = qa.auth(session)
    And request {}
    When method post
    Then status 200

    * eval qa.product(second, { stock: 1 })
    Given path 'products', second
    When method get
    Then status 200
    And match response.stock == 1
    * def before = qa.snapshot().stateSha

    Given path 'orders', 'checkout'
    And header Authorization = qa.auth(session)
    And request {}
    When method post
    Then status 409

    Given path 'orders'
    And header Authorization = qa.auth(session)
    When method get
    Then status 200
    And match response == []

    Given path 'products', first
    When method get
    Then status 200
    And match response.stock == f.products.main.stock

    Given path 'products', second
    When method get
    Then status 200
    And match response.stock == 1
    * match qa.snapshot().stateSha == before

  @CP-058
  Scenario: CP-058.reprice - Mostrar precios vigentes y recalcular checkout
    * def f = qa.start('integration')
    * def session = qa.login(f)
    * def productId = f.products.main.id
    * eval qa.add(f, session, productId, 2)
    * eval qa.product(productId, { price: f.updatedProduct.price })
    * def cart = qa.cart(f, session)
    * match cart.items == '#[1]'
    * match cart.items[0] contains { productId: '#(productId)', quantity: 2, lineTotal: 36200 }
    * match cart.items[0].product.price == 18100

    Given url f.baseUrl
    And path 'orders', 'quote'
    And header Authorization = qa.auth(session)
    And request {}
    When method post
    Then status 200
    And match response contains { subtotal: 36200, tax: 6878 }
    * def quoteTotal = response.total

    * eval qa.product(productId, { price: 19200 })
    Given path 'orders', 'checkout'
    And header Authorization = qa.auth(session)
    And request {}
    When method post
    Then status 201
    And match response contains { status: 'pagado', subtotal: 38400, tax: 7296 }
    And match response.items == '#[1]'
    And match response.items[0] contains { productId: '#(productId)', unitPrice: 19200, quantity: 2 }
    And match response.total == 45696 + response.shipping
    And match response.total != quoteTotal
