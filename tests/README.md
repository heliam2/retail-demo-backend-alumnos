# Pruebas del backend de entrega

## Ruta rápida: backend independiente

Este checkout basta para Karate y Jest; no requiere el frontend ni carpetas del curso.
Con autorización para preparar herramientas, instala las versiones del lockfile:

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
node --version
java -version
jbang.cmd --offline --version
npm.cmd run karate:oficial
```

En POSIX sustituye `npm.cmd` por `npm` y `jbang.cmd` por `jbang`.
Validado con Node 22.20.0, npm 10.9.3, Java 17.0.13, JBang 0.138.0 y Karate 1.5.2.
Karate requiere la coordenada `io.karatelabs:karate-core:1.5.2:all` previamente cacheada.
El runner es offline: si falta Java/JBang/el artefacto, detenerse y preparar esa versión por separado con autorización; no descarga “latest”.
No iniciar backend manualmente. Solo usa puertos en 127.0.0.1 y datos sintéticos propios; rechaza `BASE_URL` y no carga `.env` ni el `data.json` del checkout.

## Comandos y resultados

```powershell
npm.cmd run karate:oficial -- CP-050
npm.cmd run karate:oficial -- CP-051
npm.cmd run karate:oficial -- CP-027
npm.cmd run karate:oficial -- TECH.address-update
npm.cmd run lint
npm.cmd run test:unitarias
npm.cmd run test:contrato
node --test tests/entrega-v137/harness.test.cjs tests/entrega-v137/fixtures.test.cjs tests/entrega-v137/native-report.test.cjs tests/entrega-v137/legacy-admin.test.cjs
node --test tests/entrega-v137/native-control.test.cjs
```

Entrega activa: **73 variantes: 45 de componente y 28 de integración**, incluyendo una regresión técnica sin CP. El manifiesto está en `entrega-v137/migration-cases.cjs`.
Salida `0`: selección completa sin fallos técnicos ni aserciones fallidas; `1`: aserciones fallidas; `2`: bloqueo, ejecución incompleta, fallo técnico o limpieza no verificable.
Jest conserva las tres pruebas docentes de `adminRequired`; los helpers y la configuración Karate docente conservan las credenciales de administrador originales. Eso no incorpora CP-074 al alcance oficial. Contrato inspecciona **todas** las rutas con persistencia fail-closed, sin abrir puertos ni tocar datos reales incluso si no existe data.json.
Los archivos `.jest-baseline.cjs` son fuentes históricas, no descubiertas por `npm test`.

Cada corrida imprime JSON nuevo, HTML nativo saneado e inventario en `target/`. Mantener la carpeta HTML completa para navegar por casos/pasos. No distribuir reportes crudos, credenciales, capturas o datos sin política y revisión explícitas. Los reportes locales están ignorados por Git.
Los controles Node prueban herramientas, fixtures y limpieza, no reglas de negocio; fixtures inicia HTTP loopback, y native-control inicia Java offline sin HTTP.
La [guía del runner](entrega-v137/README.md) detalla evidencia y limitaciones.

## Oráculos y snapshot, no aprobación de entrega

El IVA 21 % es una mutación de ejercicio publicada por decisión expresa, separada de la automatización. Los oráculos de matriz permanecen en **IVA 19 %**. También se conservan rechazos de CP-027 y despacho de $0/$5.000 aunque el backend discrepe. No modificar expectativas, omitir escenarios ni ampliar estados para obtener verde.
Validación local: Karate, 73 variantes ejecutadas, 48 PASS/25 FAIL, ninguna sin ejecutar y cierre 73/73. CP-050 y CP-051 son **FAIL ejecutados**, no pendientes de ejecución. Jest combinado: 120 pruebas, 114 PASS/6 FAIL (CP-027 y cinco bordes de IVA 19 % frente a 21 %). Contrato: 5/5; controles: 23/23; control nativo: 1/1; lint: 0 errores y 18 advertencias de llamadas `console` ya presentes en código y harness, ahora también inspeccionado como CommonJS. No es aceptación del profesor ni autorización para desplegar.

Referencia: matriz v1.37, **74 IDs**, SHA-256 `a2198300624d06f5043a0b256873cc00f0d5140a927310d00436dd607f4a84f8`. No se distribuye el Excel privado ni se requiere el repositorio del curso.

De los 74 IDs del Excel original, **54 tienen automatización vigente**, seis están sin implementar (CP-056/057/059/062/063/071), CP-061 es manual y trece quedan fuera del inventario activo (CP-001/008/009/012/013/029/031/037/038/041/045/055/074). Hay 52 implementaciones completas respecto del inventario y dos parciales: CP-023/048. CP-023 y CP-069 tienen variantes en Karate y Playwright y se cuentan una sola vez en el balance conjunto. La selección y el resultado no equivalen a aprobación.

Snapshot local del 9 de diciembre de 2026: 30 IDs automatizados sin fallos observados, 32 con al menos un fallo y 1 parcial con subprueba verde. CP-061 requiere revisión humana y no se cuenta como aprobación automatizada.

## Trazabilidad portable de esta suite

La tabla resume criterios implementados; variantes exactas, fuentes preservadas, fixtures y comandos están en el manifiesto. PASS/FAIL son conteos de variantes de esta corrida, no aprobación integral del CP. CP-023 continúa parcial.

| CP | Criterio verificado | Nivel | Archivo activo relativo a tests/ | Snapshot |
|---|---|---|---|---|
| CP-002 | Nombre entre 2 y 50 caracteres; rechazar extremos externos | componentes | `entrega-v137/componentes/auth-profile.feature` | 2 PASS / 2 FAIL |
| CP-003 | Rechazar correo duplicado sin distinguir mayúsculas | componentes | `entrega-v137/componentes/auth-profile.feature` | 1 PASS / 0 FAIL |
| CP-004 | Rechazar formatos de correo inválidos | componentes | `entrega-v137/componentes/auth-profile.feature` | 4 PASS / 0 FAIL |
| CP-005 | Contraseña de registro: mínimo de seis caracteres | componentes | `entrega-v137/componentes/auth-profile.feature` | 2 PASS / 0 FAIL |
| CP-006 | Login de cliente y JWT con duración de dos horas | integracion | `entrega-v137/integracion/auth-profile.feature` | 1 PASS / 0 FAIL |
| CP-007 | Credenciales incorrectas: error genérico equivalente | componentes | `entrega-v137/componentes/auth-profile.feature` | 1 PASS / 0 FAIL |
| CP-016 | Producto sin stock: rechazo sin modificar el carro | componentes | `entrega-v137/componentes/cart-checkout.feature` | 1 PASS / 0 FAIL |
| CP-017 | Cantidad: aceptar 1–5 y conservar línea ante rechazo | componentes | `entrega-v137/componentes/cart-checkout.feature` | 3 PASS / 1 FAIL |
| CP-018 | Rechazar cantidad seis; comparte variante con CP-017 | componentes | `entrega-v137/componentes/cart-checkout.feature` | 0 PASS / 1 FAIL |
| CP-019 | Acumular cantidades al agregar el mismo producto | integracion | `entrega-v137/integracion/cart-checkout.feature` | 1 PASS / 0 FAIL |
| CP-021 | Conservar carro al iniciar otra sesión | integracion | `entrega-v137/integracion/cart-checkout.feature` | 1 PASS / 0 FAIL |
| CP-022 | Checkout vacío: rechazo y cero persistencia | componentes | `entrega-v137/componentes/cart-checkout.feature` | 1 PASS / 0 FAIL |
| CP-023 | Cotizar tres productos e IVA 19; envío solo como importe incluido, no regional (parcial) | integracion | `entrega-v137/integracion/cart-checkout.feature` | 0 PASS / 1 FAIL |
| CP-024 | Cupón válido: descuento, IVA 19 y total coherentes | integracion | `entrega-v137/integracion/coupon-quote.feature` | 0 PASS / 1 FAIL |
| CP-025 | Aceptar el mínimo exacto del cupón | integracion | `entrega-v137/integracion/coupon-quote.feature` | 1 PASS / 0 FAIL |
| CP-026 | Tabla de decisión: actividad, vigencia y subtotal | integracion | `entrega-v137/integracion/coupon-quote.feature` | 9 PASS / 0 FAIL |
| CP-027 | Rechazar segundo uso de cupón y permitir primer uso de otra cuenta | componentes, integracion | `entrega-v137/componentes/coupon-use.feature`<br>`entrega-v137/integracion/coupon-use.feature` | 1 PASS / 2 FAIL |
| CP-028 | Redondeo half-up de descuento e IVA 19 a pesos enteros | componentes | `entrega-v137/componentes/cart-checkout.feature` | 0 PASS / 1 FAIL |
| CP-030 | Rechazar checkout cuando baja el stock después de cotizar, sin cambios parciales | integracion | `entrega-v137/integracion/cart-checkout.feature` | 1 PASS / 0 FAIL |
| CP-032 | Detalle propio conserva nombre y precio de la compra | integracion | `entrega-v137/integracion/order-history.feature` | 1 PASS / 0 FAIL |
| CP-033 | Pedido ajeno: HTTP 403/404 sin datos; control positivo del propietario | integracion | `entrega-v137/integracion/order-access.feature` | 0 PASS / 1 FAIL |
| CP-040 | Reseñas y promedio solo del producto consultado | componentes | `entrega-v137/componentes/reviews.feature` | 1 PASS / 0 FAIL |
| CP-042 | Rechazar rating cero sin guardar | componentes | `entrega-v137/componentes/reviews.feature` | 1 PASS / 0 FAIL |
| CP-043 | Rechazar rating seis sin guardar | componentes | `entrega-v137/componentes/reviews.feature` | 1 PASS / 0 FAIL |
| CP-044 | Actualizar reseña propia sin duplicarla | integracion | `entrega-v137/integracion/reviews.feature` | 1 PASS / 0 FAIL |
| CP-049 | Actualizar datos personales y persistirlos | integracion | `entrega-v137/integracion/auth-profile.feature` | 1 PASS / 0 FAIL |
| CP-050 | Campo correo inmutable: HTTP 400, perfil intacto y cero escrituras | componentes | `entrega-v137/componentes/auth-profile.feature` | 0 PASS / 1 FAIL |
| CP-051 | Campo rol inmutable: HTTP 400, perfil intacto y cero escrituras | componentes | `entrega-v137/componentes/auth-profile.feature` | 0 PASS / 1 FAIL |
| CP-052 | Cambiar contraseña válida; la anterior deja de autenticar | integracion | `entrega-v137/integracion/auth-profile.feature` | 1 PASS / 0 FAIL |
| CP-053 | Rechazar reutilización de la misma contraseña | componentes | `entrega-v137/componentes/auth-profile.feature` | 0 PASS / 1 FAIL |
| CP-054 | Política de longitud y clases de la contraseña nueva | componentes | `entrega-v137/componentes/auth-profile.feature` | 3 PASS / 4 FAIL |
| CP-058 | Mostrar precio vigente y recalcular el checkout con IVA 19 % | integracion | `entrega-v137/integracion/cart-checkout.feature` | 0 PASS / 1 FAIL |
| CP-060 | HTTP 500 genérico sin detalle interno | componentes | `entrega-v137/componentes/auth-profile.feature` | 1 PASS / 0 FAIL |
| CP-064 | Registro: límites de longitud máxima de contraseña | componentes | `entrega-v137/componentes/auth-profile.feature` | 2 PASS / 1 FAIL |
| CP-065 | Registro: letras, dígitos y carácter especial | componentes | `entrega-v137/componentes/auth-profile.feature` | 1 PASS / 3 FAIL |
| CP-067 | Expirar a las dos horas desde login, no desde actividad | integracion | `entrega-v137/integracion/auth-profile.feature` | 1 PASS / 0 FAIL |
| CP-068 | Cotización Valparaíso: costo 0, no cobro final de checkout | integracion | `entrega-v137/integracion/shipping.feature` | 0 PASS / 1 FAIL |
| CP-069 | Cotización Temuco: costo 5000, no cobro final de checkout | integracion | `entrega-v137/integracion/shipping.feature` | 0 PASS / 1 FAIL |
| CP-072 | Compra de otro producto no habilita reseña del consultado | componentes | `entrega-v137/componentes/reviews.feature` | 0 PASS / 1 FAIL |
| CP-073 | Comentario de reseña: límites499/500/501 | componentes | `entrega-v137/componentes/reviews.feature` | 2 PASS / 1 FAIL |

`TECH.address-update`: integración, actualización parcial de dirección persiste sin cambiar campos omitidos; fuente `integracion/addresses/addresses.v137.jest-baseline.cjs`, sin CP asignado.

## Material docente y CI

[Componente](componentes/README.md), [integración](integracion/README.md), [unitarias](unitarias/README.md) y [E2E API](e2e/README.md) conservan ejemplos y conceptos.
`npm run karate -- ...` es el lanzador docente, **no el oficial**: admite BASE_URL y demos que resetean datos. Usarlo únicamente en una instancia descartable autorizada, nunca compartida, certificación o producción.
El push a `dev/qa-retail-team-tests` no activa el pipeline de main; estos controles se ejecutan localmente. No se alteraron CI, despliegues ni gates para aceptar fallos conocidos.
