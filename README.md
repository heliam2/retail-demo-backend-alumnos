# QA Retail — Backend

## Ejecutar las pruebas de entrega

Desde esta carpeta, en PowerShell:

```powershell
npm.cmd run karate:oficial
```

Ejecuta los **73 escenarios activos de componente e integración**, sin Jest y
sin levantar el backend manualmente. Requiere Node, dependencias ya instaladas
y Java/JBang con Karate 1.5.2 en caché; no instala ni descarga herramientas.
Usa solo servidores loopback y datos sintéticos descartables independientes.

Las rutas de los reportes nuevos y saneados se imprimen al terminar, incluso
si fallan aserciones: JSON `target/karate-oficial-<UTC>-<id>.json` y HTML nativo
`target/khtml-<id>/karate-summary.html`. Abre este último en un navegador local
y conserva su carpeta completa para navegar a escenarios, pasos y estados de fallo.
Los dumps HTTP y stack traces se omiten; el JSON conserva diagnósticos tipados
con estado e importes esperados/observados cuando están disponibles. Los valores
sensibles se enmascaran; si la
verificación de seguridad o coherencia falla, el HTML se retiene y la salida
es `2`. No se publica ni sube evidencia. El archivo `*.artifacts.json` adjunto
inventaría rutas, tamaños, SHA-256 y limpieza.
Salida `0`: pasa todo; `1`: aserciones fallidas; `2`: bloqueo o ejecución/cierre
incompletos. CP-045/074 están fuera de alcance y no se cuentan como aprobados.
La [guía de pruebas](tests/README.md) explica selección, fuentes y límites.

## Aplicación y material docente

La **API REST completa** que le da vida a la tienda simulada "ChileRetail": maneja
catálogo, autenticación, carro, checkout, órdenes, reseñas, wishlist, direcciones y
envíos con lógica de negocio real (no son mocks ni respuestas fijas). Es la mitad
backend del proyecto — el frontend vive en el repo hermano
[`retail-demo-frontend`](https://github.com/heliam2/retail-demo-frontend-alumnos);

Pensado como campo de práctica de QA: además de servir la API, viene con las
**pruebas unitarias ya escritas** (suites docentes Jest y regresiones adicionales) como referencia. Las
**pruebas de componente y de integración las escribes tú**. Incluye un hook
(`POST /api/test/reset`) para resetear el estado y practicar sin miedo a romper nada.

## Qué se puede hacer

- **Levantar una API de e-commerce real** en minutos, sin base de datos externa
  (persiste en un `data.json` local) — ideal para practicar sin infraestructura.
- **Ejercitar los 8 recursos del dominio**: productos, carro, checkout/órdenes,
  autenticación, reseñas, wishlist, direcciones y cotización de envío — cada uno con
  reglas de negocio reales (stock, cupones, IVA, roles, validación de RUT chileno,
  etc.), no solo CRUDs planos.
- **Correr y estudiar las pruebas unitarias** ya implementadas como ejemplo de cómo se
  ven en la práctica.
- **Escribir tus propios tests de componente e integración** (Jest + Supertest o Karate) contra endpoints reales, con datos
  de seed variados (distintos niveles de stock, cupones con distintos estados, etc.)
  para explorar casos negativos.
- **Practicar autorización** (401 vs 403) con dos roles reales: cliente y admin.
- **Usarlo como backend del frontend** (`retail-demo-frontend`) para probar el flujo
  end-to-end de una compra completa.

| | |
|---|---|
| Stack | Node.js + Express 4 (CommonJS) |
| Puerto | `4000` (`/api/...`) |
| Arquitectura | Rutas → **Repository pattern** → `db.js` (Singleton + Unit of Work) |
| Persistencia | Archivo `data.json` (no hay BD real) |
| Auth | JWT (`jsonwebtoken`) + `bcryptjs` |
| Tests | Jest (unitarias incluidas; componente e integración las escribes tú) |

---

## Cómo levantarlo

```bash
npm install
cp .env.example .env
npm run dev              # equivalente a "npm start": node src/server.js -> http://localhost:4000
```

## Explorar la API con Postman

En la carpeta [`postman/`](./postman) hay una colección lista para importar:

| Archivo | Para qué |
|---|---|
| `QA-Retail.postman_collection.json` | 40 peticiones agrupadas por módulo (autenticación, productos, carro, pedidos, reseñas, favoritos, direcciones, admin...) |
| `QA-Retail.postman_environment.json` | Entorno «QA Retail · Local» con la variable `baseUrl` (`http://localhost:4000/api`) |

**Cómo usarla**
1. Instala [Postman](https://www.postman.com/downloads/) y abre la app.
2. **Import** → selecciona los dos archivos de `postman/`.
3. Arriba a la derecha elige el entorno **QA Retail · Local**.
4. Levanta el backend (`npm run dev`).
5. Ejecuta en orden `00 · Sistema > Reset de datos`, `01 · Autenticación > Login cliente` y `Login administrador`: los tokens se guardan solos en variables de la colección.
6. Explora el resto de las carpetas. Para probar el pago, antes necesitas productos en el carro (`04 · Carro`).

Puedes ejecutar toda la colección en orden con **Run collection**. Las peticiones son un punto de partida: cambia cuerpos y parámetros para observar cómo responde la API en otros escenarios.

## Cómo correr los tests

El comando de entrega está al inicio de este documento. Las pruebas están
organizadas **por nivel y dominio**. La [guía de pruebas](tests/README.md)
explica las suites, la selección por CP y los reportes. La guía incluye trazabilidad portable por CP, preparación Windows/POSIX y resultados locales separados por herramienta. No requiere el repositorio del curso ni un servidor compartido.

### Credenciales de demo

| Rol | Email | Password |
|---|---|---|
| Cliente | `cliente@demo.cl` | `Demo1234` |
| Admin | `admin@demo.cl` | `Admin1234` |

---

## Arranque y capas

- `src/server.js` → carga `.env` (`dotenv`) y levanta el `app`.
- `src/app.js` → crea el Express, aplica `cors()` y `express.json()`, registra rutas y
  dos manejadores finales: **404** (`Ruta no encontrada`) y **error 500 centralizado**.
- `src/db.js` → la "base de datos": Singleton en memoria + Unit of Work (ver abajo).
- `src/repositories/*.repository.js` → **capa Repository**: cada ruta accede a los datos
  únicamente a través de estas funciones, nunca llamando `getState()`/`persist()` de
  `db.js` directamente. Un repository por entidad (`cart`, `product`, `order`, `user`,
  `review`, `wishlist`, `address`, `coupon`), más `unit-of-work.js` (ver abajo).
- `src/routes/*.routes.js` → un router por recurso; contienen solo validación de input,
  autorización y forma de la respuesta (transaction script delgado) — la lógica de
  acceso a datos vive en el repository correspondiente.
- `src/middleware/auth.middleware.js` → `authRequired` y `adminRequired`.
- `src/utils/` → lógica de negocio pura (`pricing.js`, `rut.js`).

## La "base de datos" (`db.js`) — Singleton + Unit of Work

- Todo el estado vive **en memoria** en un objeto `state` (un Singleton: `require("./db")`
  siempre devuelve la misma instancia gracias al cache de módulos de Node) y se
  **persiste a disco** (`data.json`) en cada escritura con `persist()`.
- **Unit of Work:** `runInTransaction(fn)` colapsa varias llamadas a `persist()` dentro
  de `fn` en **una sola escritura a disco**, al salir de la transacción más externa (y
  ninguna si `fn` lanza una excepción). Los repositories no cambian nada para usarlo —
  siguen llamando `persist()` como siempre; es `persist()` la que decide si escribe de
  inmediato o difiere. Lo usa `orders.routes.js` en el checkout (descuenta stock +
  crea la orden + vacía el carro como una sola unidad de trabajo).
- `seedData()` genera el estado inicial: 2 usuarios (`cliente@demo.cl / Demo1234`,
  `admin@demo.cl / Admin1234`), 24 productos en 6 categorías, 3 tiendas físicas con
  inventario por tienda, 4 cupones de descuento, y colecciones vacías para carros,
  órdenes, reseñas, favoritos y direcciones.
- Las **imágenes son SVG generados localmente** (data URI con íconos estilo Lucide)
  para que funcione sin internet.
- `nextIds` simula los autoincrementales.
- **Test hook clave:** `POST /api/test/reset` vuelve a llamar `seedData()` → cada suite
  de tests parte de datos conocidos y reproducibles.
- **Cuidado:** `data.json` es un archivo real compartido entre cualquier proceso que
  corra el backend. Si corres `npm test` (Jest real, sin mocks de `fs`) y después
  levantas el servidor con `npm run dev`, vas a heredar el estado que dejó el último
  test — pégale a `POST /api/test/reset` para volver al seed conocido.

## Autenticación y autorización

- `POST /auth/register` y `/auth/login` devuelven `{ token, user }`. El token es un JWT
  firmado con `JWT_SECRET`, expira en **2h**, y su payload lleva `{ id, email, role }`.
- Las contraseñas se guardan **hasheadas con bcrypt**; `publicUser()` nunca expone el hash.
- `authRequired`: lee `Authorization: Bearer <token>`, verifica el JWT y pone `req.user`.
  Sin token → **401**; token inválido/expirado → **401**.
- `adminRequired`: si `req.user.role !== "admin"` → **403**.
- Esto permite practicar la distinción **401 (no autenticado) vs 403 (autenticado sin
  permiso)**.

## Rutas principales (contratos de la API)

El contrato formal (OpenAPI 3.0) de todos los endpoints —parámetros, cuerpos de
petición, respuestas y códigos de estado, incluidos los casos negativos a
propósito— vive en [`openapi.yaml`](./openapi.yaml). Se escribió **contract
first** respecto del resto de la documentación: describe el comportamiento que
cada ruta debe cumplir, no solo el que tiene hoy. Para explorarlo de forma
interactiva, pega su contenido en [editor.swagger.io](https://editor.swagger.io)
o ábrelo con cualquier visor de OpenAPI.

| Recurso | Endpoints | Notas de negocio |
|---|---|---|
| **auth** | `POST /register`, `POST /login`, `GET/PUT /me`, `PUT /password` | Valida email, largo de password (≥6), teléfono chileno, RUT (módulo 11), fecha de nacimiento. Email/rol/puntos no editables. |
| **products** | `GET /` (filtros `?category=&search=`), `GET /:id`, `GET /:id/availability` | `availability` cruza `storeInventory` con `stores`. `POST/PUT/DELETE` requieren **admin**. |
| **cart** | `GET /`, `POST /items`, `PUT /items/:productId`, `DELETE /items/:productId` | Todo el router usa `authRequired`. Valida `quantity > 0`, acumula si ya existe, y rechaza con **409** si supera el `stock`. Respuesta "enriquecida" con producto y `lineTotal`. |
| **orders** | `POST /quote`, `POST /checkout`, `GET /`, `GET /:id` | `quote` calcula totales **sin efectos secundarios**. `checkout` **revalida stock**, descuenta stock, crea la orden con snapshot de ítems y precios, vacía el carro, estado `"pagado"` — todo envuelto en una transacción (Unit of Work). |
| **reviews** | `GET /product/:id`, `POST /`, `DELETE /:id` | Rating entero 1–5; un review por usuario/producto (si existe, se actualiza); solo el autor puede borrar (**403** si no). |
| **wishlist** | `GET /`, `POST /items`, `DELETE /items/:productId` | Idempotente (no duplica). |
| **addresses** | CRUD completo bajo `authRequired` | Campos obligatorios `label, street, city, region`. |
| **admin/orders** | `GET /`, `GET /:id`, `PUT /:id/status` | Router entero bajo `authRequired + adminRequired`. Flujo esperado: `pagado → enviado → entregado` (o `cancelado`). |
| **shipping** | `POST /quote` `{ productId, comuna }` | Comunas express (llega mañana, $0), estándar ($2.990, 2 días) o resto ($4.990, 3–5 días). |

## Lógica de precios (`utils/pricing.js`) — el corazón para pruebas unitarias

`calculateOrderTotals()` aplica, **en este orden**:
1. `subtotal` = Σ (precio × cantidad).
2. Valida cupón: existencia, `active`, no expirado, `subtotal ≥ minOrderAmount`. Si falla → `{ error }`.
3. `discount` = redondeo(subtotal × %).
4. `tax` = **21% IVA en el ejercicio publicado**, sobre (subtotal − descuento). Los oráculos independientes de la matriz conservan **19%**; esa discrepancia debe permanecer visible.
5. `shipping` = **$0 si (subtotal − descuento) ≥ $30.000**, si no **$3.000**.
6. `total` = base + IVA + envío.

Está aislada a propósito: es ideal para **clases de equivalencia y valores límite**.

## Utilidad de RUT (`utils/rut.js`)

Normaliza, valida cuerpo + dígito verificador con **algoritmo módulo 11**, y formatea
`18420789K → 18.420.789-K`.

---

## Pruebas disponibles

| Nivel | Organización | Alcance |
|---|---|---|
| Unitaria | `tests/unitarias/` | Lógica, middleware y repositorios; conserva las suites docentes. |
| Contrato | `tests/contrato/openapi/` | Correspondencia OpenAPI y rutas implementadas. |
| Componente | `tests/entrega-v137/componentes/` | API oficial por HTTP con colaboradores doblados; demos en `tests/componentes/`. |
| Integración | `tests/entrega-v137/integracion/` | API oficial con repositorios y JSON reales; despacho, direcciones y demos en `tests/integracion/`. |
| E2E API | `tests/e2e/checkout/` | Recorrido de compra de Karate, no interfaz. |
| E2E UI | Repositorio frontend | Playwright con sistema local aislado; los dobles UI se identifican por su nivel real. |

La carpeta facilita encontrar la prueba, pero **no cambia lo que realmente verifica**.
Consulta los comandos y prerrequisitos en [tests/README.md](tests/README.md).
`npm test` descubre las unitarias y el contrato; las fuentes `.jest-baseline.cjs` no se descubren;
no ejecuta Karate ni Playwright. Para la API migrada de v1.37, usa
`npm run karate:oficial` o `npm run karate:oficial -- CP-023`.
Los fallos conocidos se conservan: una prueba implementada no equivale a una regla aprobada.

---

## Decisiones de diseño orientadas a QA

- **Sin BD real ni dependencias nativas**: fácil de levantar en un laboratorio/sala de
  clases; ejercicio propuesto (en los comentarios del código): migrar `db.js` a
  SQLite/Postgres **sin romper los contratos** de la API — el Repository pattern ya
  existente hace ese cambio localizado a `src/repositories/`, sin tocar rutas.
- **`POST /api/test/reset`**: hook explícito para tests reproducibles.
- **Lógica de negocio aislada** (`pricing.js`, `rut.js`): pruebas unitarias con
  valores límite.
- **Datos de seed variados**: distintos estados de cupón y niveles de stock entre los
  productos, listos para explorar casos negativos.

## Herramientas y stack

| Herramienta | Para qué |
|---|---|
| Express 4 | Servidor HTTP / routing |
| `jsonwebtoken` + `bcryptjs` | Auth JWT y hash de contraseñas |
| `dotenv`, `cors` | Config por `.env`, CORS |
| Jest | Unitarias, contrato y regresión técnica de dirección |
| Supertest | Peticiones HTTP en las pruebas Jest que lo utilizan |
| Karate DSL 1.5.2 (Gherkin) | API oficial v1.37 con ejecutor aislado; demos con el ejecutor original |
| Repository pattern | `src/repositories/*` — aísla el acceso a datos de las rutas |
| Singleton | `db.js` — un único `state` compartido vía cache de módulos de Node |
| Unit of Work | `db.js: runInTransaction()` — colapsa varias escrituras en una sola |
