@oficial-v137 @env=v137-local @parallel=false
Feature: Real review routes with a persistence double

  Background:
    * def qa = call read('file:tests/entrega-v137/support/setup.js')
    * configure afterScenario = function(){ qa.close() }

  @CP-040
  Scenario: CP-040.list - Visualizar reseñas y promedio de producto
    * def f = qa.start('component', 'review-list')
    * def session = qa.login(f)

    Given url f.baseUrl
    And path 'reviews', 'product', f.products.main.id
    When method get
    Then status 200
    * def ids = response.reviews.map(x => x.id).sort((a, b) => a - b)
    * def actual = { ids: '#(ids)', count: '#(response.count)', average: '#(response.average)' }
    * match actual == { ids: [21, 22], count: 2, average: 3.5 }

  Scenario Outline: <variant> - Validar calificación o longitud de la reseña sin persistir rechazos
    * def f = qa.start('component', 'review-eligible')
    * def productId = f.products.main.id
    * def session = qa.login(f)
    * def rating = <rating>
    * def accepted = <accepted>
    * def comment = <length> === 0 ? 'Synthetic comment' : 'x'.repeat(<length>)

    Given url f.baseUrl
    And path 'reviews'
    And header Authorization = qa.auth(session)
    And request { productId: '#(productId)', rating: '#(rating)', comment: '#(comment)' }
    When method post
    * def status = responseStatus
    * def posted = response

    Given path 'reviews', 'product', productId
    When method get
    Then status 200
    * def policy = accepted ? status === 201 : status >= 400 && status < 500
    * def actual = { policyStatus: '#(policy)', count: '#(response.count)', writes: '#(qa.snapshot().writes)' }
    * match actual == { policyStatus: true, count: '#(Number(accepted))', writes: '#(Number(accepted))' }
    * match response.reviews == (accepted ? '#[1]' : [])
    * def review = accepted ? response.reviews[0] : {}
    * def expected = accepted ? { id: posted.id, userId: f.customer.id, rating: rating, comment: comment } : {}
    * assert !accepted || Number.isInteger(posted.id)
    * match review contains expected

    @CP-042
    Examples:
      | variant            | rating | length | accepted |
      | CP-042.rating-0    | 0      | 0      | false    |

    @CP-043
    Examples:
      | variant            | rating | length | accepted |
      | CP-043.rating-6    | 6      | 0      | false    |

    @CP-073
    Examples:
      | variant            | rating | length | accepted |
      | CP-073.comment-499 | 4      | 499    | true     |
      | CP-073.comment-500 | 4      | 500    | true     |
      | CP-073.comment-501 | 4      | 501    | false    |

  @CP-072
  Scenario: CP-072.no-prior-purchase - Rechazar y no guardar una reseña de un producto no comprado
    * def f = qa.start('component', 'review-eligible')
    * def session = qa.login(f)
    * def purchasedProduct = f.products.main.id
    * def productId = f.products.second.id
    * assert productId !== purchasedProduct

    Given url f.baseUrl
    And path 'orders'
    And header Authorization = qa.auth(session)
    When method get
    Then status 200
    And match response == '#[1]'
    And match response[0].status == 'pagado'
    And match response[0].items[*].productId == [ '#(purchasedProduct)' ]

    Given path 'reviews', 'product', productId
    When method get
    Then status 200
    And match response == { reviews: [], count: 0, average: null }
    * def reviewsBefore = response
    * def writesBefore = qa.snapshot().writes

    Given path 'reviews'
    And header Authorization = qa.auth(session)
    And request { productId: '#(productId)', rating: 4, comment: 'Synthetic review' }
    When method post
    * def submitStatus = responseStatus

    Given path 'reviews', 'product', productId
    When method get
    * def listStatus = responseStatus
    * def reviewsAfter = response
    * def writes = qa.snapshot().writes - writesBefore
    * def actual = { status: '#(submitStatus)', listStatus: '#(listStatus)', reviewCount: '#(reviewsAfter.count)', reviewsUnchanged: '#(karate.match(reviewsAfter, reviewsBefore).pass)', writes: '#(writes)' }
    * match actual == { status: '#? _ >= 400 && _ < 500 && _ != 401', listStatus: 200, reviewCount: 0, reviewsUnchanged: true, writes: 0 }
