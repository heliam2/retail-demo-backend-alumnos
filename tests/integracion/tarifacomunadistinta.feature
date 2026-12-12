# ID: CP-HU04-005
# Caso: Verificar la tarifa de envio para una comuna distinta de la comuna de origen.
@integracion
Feature: Cotizar envio a una comuna distinta del origen

  Background:
    * url baseUrl

    Given path 'test/reset'
    When method post
    Then status 200

  Scenario: Se cobra la tarifa definida para otra comuna

    # Comuna de origen: Valparaiso.
    # Comuna de destino: Santiago.
    # El endpoint recibe la comuna de destino; no recibe la comuna de origen.

    # ===== Paso 1: Ingresar la comuna =====
    * def comunaDestino = 'Talca'

    # ===== Paso 2: Solicitar la cotizacion =====
    Given path 'shipping/quote'
    And request { productId: '#(productos.caro.id)', comuna: '#(comunaDestino)' }
    When method post
    Then status 200

    # ===== Paso 3: Revisar el valor del envio =====
    And match response.comuna == comunaDestino
    And match response.cost == 4990