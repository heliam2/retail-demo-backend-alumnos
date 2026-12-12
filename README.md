# QA Retail — Backend · entrega final

Rama docente: `dev/qa-retail-team-tests`. Esta versión conserva la API y la automatización oficial de la entrega. El [frontend](https://github.com/heliam2/retail-demo-frontend-alumnos/tree/dev/qa-retail-team-tests) debe estar en la misma rama, en un directorio hermano.

## Preparación

En un directorio de trabajo, clona ambos repositorios:

```powershell
git clone --branch dev/qa-retail-team-tests https://github.com/heliam2/retail-demo-backend-alumnos.git
git clone --branch dev/qa-retail-team-tests https://github.com/heliam2/retail-demo-frontend-alumnos.git
```

En cada clon ejecuta `npm.cmd ci --ignore-scripts --no-audit --no-fund`. Ambiente local verificado: Node 22.20.0, Java 17, JBang, Karate 1.5.2 en caché, Chrome y Chromium para Playwright 1.65.1. En Windows, `jbang.cmd` debe estar en PATH junto a su `jbang.jar`. Si Karate no está en caché, prepara el artefacto fijado con `jbang run io.karatelabs:karate-core:1.5.2:all --help` en una sesión con red autorizada. Si falta Chromium, en el frontend ejecuta `npx.cmd --no-install playwright install chromium` como paso explícito de instalación. Los runners oficiales no instalan ni descargan herramientas. En POSIX, usa `npm` y `npx` en lugar de los ejecutables `.cmd`.

## Ejecutar la entrega

Desde **cada repositorio**, ejecuta:

```powershell
npm.cmd run test:entrega
```

| Repositorio | Cobertura oficial | Artefactos que imprime el runner |
|---|---|---|
| Backend | 43 CP, 85 variantes Karate | `target/karate-oficial-*.json`, resumen HTML nativo e inventario SHA-256 |
| Frontend | CP-023-01 y CP-069-01 en Playwright | `playwright-report/oficial/<corrida>/index.html`, `results.json`, `metadata.json` y `cleanup.json` |

No levantes servidores previamente: los runners usan loopback, datos sintéticos y copias descartables. Mantén los archivos sin cambios entre las dos corridas para poder consolidarlas. Salidas: **0** ejecución completa sin fallos, **1** fallos de aserción, **2** bloqueo técnico o ejecución no verificable.

## Consolidar y consultar la evidencia

Desde el backend, con los dos JSON impresos por los runners:

```powershell
node tests/entrega-v137/consolidate.cjs --by-tool '<JSON de Karate>' '<results.json de Playwright>' |
  Set-Content -Encoding utf8 .\target\consolidado-por-herramienta.json
```

Reemplaza los marcadores por las rutas reales. Conserva `metadata.json` y `cleanup.json` junto al `results.json`. La salida `--by-tool` cuenta **45 pares CP/herramienta de 43 CP únicos**: CP-023 y CP-069 se contabilizan una vez en cada herramienta. Sin esa opción se obtiene un resultado por CP único. El comando rechaza reportes de instantáneas diferentes.

[Evidencia pública de la última ejecución de entrega](docs/evidence/entrega-final-2026-12-12.md) · [Datos de la evidencia](docs/evidence/entrega-final-2026-12-12.json) · [Guía técnica de la suite](tests/entrega-v137/README.md).

La evidencia publicada resume una ejecución local previa al empaquetado: **24 PASS y 21 FAIL** por CP/herramienta. No es una ejecución de GitHub Actions ni una afirmación de que la aplicación pasó la suite. Los reportes completos, datos, perfiles, credenciales y rutas locales se conservan fuera de Git.

## Aplicación local y referencias docentes

Para abrir la tienda en modo manual, usa los dos clones: en el backend configura un `.env` local a partir de `.env.example` (no lo subas) y ejecuta `npm.cmd run dev` (puerto 4000); en el frontend ejecuta `npm.cmd run dev` (puerto 5173). No uses este modo manual para la suite de entrega.

Se conservan los ejemplos docentes, controles y workflows originales fuera de `test:entrega`. No se cambiaron despliegues ni `main`.
