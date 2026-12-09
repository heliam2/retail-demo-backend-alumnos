# Nivel: pruebas de componente ✍️

Desde la raíz del backend, el comando único de entrega es:

```powershell
npm.cmd run karate:oficial
```

Incluye 45 escenarios de componente y 28 de integración, sin Jest ni servidor
manual. Requiere Node, dependencias instaladas y Java/JBang con Karate 1.5.2 en
caché. Genera `target/karate-oficial-<UTC>-<id>.json` y HTML nativo saneados, solo locales.
Salidas: `0` pasa todo, `1` aserciones fallidas, `2` bloqueo o cierre incompleto.

**Qué deja real:** una ruta HTTP, con su validación y su serialización.
**Qué reemplaza por dobles:** sus dependencias.

La API oficial se ejecuta desde [el lote de componente](../entrega-v137/README.md).
Aquí se conservan los archivos base de Jest y los ejemplos de `demo-clase11/`.
El [índice de pruebas](../README.md) identifica la ruta vigente de cada suite.

## Ejecutar CP-027 en VS Code

1. Abre la carpeta `QA-Retail/retail-demo-backend-alumnos` en VS Code.
2. Abre **Terminal > New Terminal** (o **Terminal > Nuevo terminal**).
3. Ejecuta desde esa carpeta:

```powershell
npm.cmd run karate:oficial -- CP-027
```

No necesitas iniciar el servidor. El comando selecciona las variantes de
componente e integración. En componente se ejecuta la ruta real con repositorios
doblados. El segundo uso devuelve 200 en vez de 400; el fallo documenta esa
brecha sin modificar la aplicación.

La [guía de ejecución](../README.md) incluye prerrequisitos y reportes. Los comandos docentes siguientes se reservan para una copia descartable previamente preparada.

## Material docente, fuera del comando de entrega

**Con Jest + Supertest** — doblas los repositories y pruebas la ruta por HTTP:

```js
jest.mock("../../src/repositories/product.repository");
const request = require("supertest");
const app = require("../../src/app");

test("GET /api/products/:id devuelve 404 si no existe", async () => {
  // ...
});
```

Convención sugerida: `tests/componentes/<recurso>.routes.test.js`

**Con Karate** — el lote oficial llama a la ruta real y dobla solo sus
colaboradores. En cambio, el ejemplo `demo-clase11/contra-doble.feature`
llama al doble del servicio entero y no ejercita la ruta de la aplicación.

## Lo que define el nivel

No es la herramienta: es que **algo esté doblado**. Si tu prueba toca `db.js` y
`data.json` de verdad, no es de componente — es de integración, y va en la
carpeta de al lado.

```bash
npm run karate:oficial -- CP-028          # ejemplo del lote oficial
npm run karate -- --tags @componente      # ejemplo docente con mock
```
