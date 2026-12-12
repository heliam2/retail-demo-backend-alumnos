# ID: verificarerrorsininfo
# Caso: Crear un producto, consultarlo y verificar el 404 para un ID inexistente.
@integracion
Feature: Crear y consultar un producto

  Background:
    * url 'http://localhost:4000/api'

    Given path 'test/reset'
    When method post
    Then status 200

    Given path 'auth/login'
    And request
    """
    {
      "email": "admin@demo.cl",
      "password": "Admin1234"
    }
    """
    When method post
    Then status 200

    * def token = response.token
    * configure headers = { Authorization: '#("Bearer " + token)' }


  Scenario: Crear un producto, consultar sus datos y buscar un ID inexistente

    # ===== Paso 1: Crear un nuevo recurso y guardar el ID generado =====
    Given path 'products'
    And request
    """
    {
      "sku": "DEMO-001",
      "name": "Producto de prueba",
      "description": "Creado desde Postman",
      "price": 9990,
      "stock": 10,
      "category": "Accesorios",
      "imageUrl": ""
    }
    """
    When method post
    Then status 201
    * def newProductId = response.id

    # ===== Paso 2: Consultar el recurso creado y validar sus datos =====
    Given path 'products', newProductId
    When method get
    Then status 200
    And match response == { id: '#(newProductId)', sku: 'DEMO-001', name: 'Producto de prueba', description: 'Creado desde Postman', price: 9990, stock: 10, category: 'Accesorios', imageUrl: '' }

    # ===== Paso 3: Consultar un ID inexistente y esperar 404 =====
    Given path 'products', newProductId + 1
    When method get
    Then status 404