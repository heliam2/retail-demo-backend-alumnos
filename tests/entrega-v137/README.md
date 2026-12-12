# Backend de entrega · un comando con Karate

## Incremento Karate UI · validación por bloques

El ejecutor incorpora Chrome Driver directo de Karate **1.5.2** y montaje React
aislado del repositorio frontend hermano. El control técnico `TECH.ui-smoke`
fue ejecutado y aprobado el **11-12-2026**; no representa un CP de negocio.
Las nuevas pruebas se revisan y ejecutan por bloques: tener un archivo `.feature`
no acredita ejecución ni aprobación. Los reportes de cada intento son la fuente
del resultado, sin sustituir fallos anteriores.

```powershell
# Desde el backend; no levantar servidores manualmente
npm.cmd run karate:oficial -- TECH.ui-smoke
npm.cmd run karate:oficial -- CP-010
npm.cmd run karate:oficial -- CP-011
```

En POSIX se usa `npm` en lugar de `npm.cmd`. Deben existir dos clones hermanos:
`retail-demo-backend-alumnos/` y `retail-demo-frontend-alumnos/`, ambos en la rama
del equipo. Se reutilizan las dependencias ya disponibles y los lockfiles,
sin instalaciones ni actualizaciones implícitas. Java/JBang deben tener Karate
1.5.2 en caché; se requiere Chrome instalado y compatible. La variable opcional
`QA_CHROME_EXECUTABLE` admite una ruta absoluta a una instalación de confianza.

El montaje está en `../retail-demo-frontend-alumnos/tests/karate-ui/` e importa
componentes, router, `AuthProvider` y `api.js` reales. Los componentes UI controlan
su frontera HTTP; las variantes API complementarias ejercitan reglas y
persistencia reales. Un doble que devuelve15días no acredita el plazo del servidor.
Las E2E existentes se conservan como regresión complementaria.

El comando de entrega `npm.cmd run test:entrega` activa `--scope candidatos-si`
y selecciona 85 variantes Karate de 43 CP.
Playwright aporta dos variantes de esos mismos casos: **CP-023-01** (coherencia del
IVA en checkout, relación documental con R5/R7/R8) y **CP-069-01** (despacho a
Santiago, cobertura directa de R2 en la cotización visible). Las variantes
`CP-023.quote` y `CP-069.temuco` de Karate se mantienen. El balance del
manifiesto es de 43 CP únicos (24 de Componentes y 19 de Integración); las dos
variantes de navegador no aumentan ese denominador. El comando Karate sin
filtros conserva sus 73 escenarios históricos. CP-012, CP-013, CP-015, CP-031, CP-037, CP-038, CP-039 y CP-047 quedan fuera
del alcance de automatización: no se ejecutan ni se cuentan en el balance.
CP-072 sigue activo y verifica el rechazo de una reseña para un producto que el cliente no compró.
Se preservan el Excel original y los resultados históricos. CP-037 y CP-038
figuran como bloqueados en la corrida anterior, no como casos activos. CP027 conserva una
variante de componente adicional, pero su nivel declarado es Integración y no se
cuenta dos veces. CP056/057/059 se
excluyen por decisión de alcance: faltan registros/consulta de pagos e identidad de
reintento de checkout. Riesgos pendientes: conciliación, autorización de pagos e
idempotencia no verificadas. No son aprobaciones ni exclusiones académicas inferidas.

Seguridad: copias temporales, perfil Chrome nuevo, proxy con destinos propios
permitidos, secretos de fixture y puertos loopback. Capturas, vídeo y trazas están
desactivados. Los caches Vite quedan dentro de la copia. El cierre verifica procesos
y descendientes; ante incertidumbre se retiene el temporal y se informa salida2,
sin publicar HTML. Hubo un intento de desarrollo abortado cuyo temporal privado se
retuvo; no se presenta como ejecución válida ni limpieza completa.

Para leer resultados: abra el HTML impreso por **ese intento**, seleccione el CP
y revise esperado frente a observado. El JSON incluye variantes, `cpBalance`,
faltantes y procedencia de ambos repositorios. Las variantes esperadas ausentes
impiden PASS del CP. El número de escenarios no es el número de CP ni de defectos.
No subir reportes crudos, perfiles ni archivos privados del curso.

### Balance de Karate y Playwright

Desde el backend, pasa el JSON de Karate y el `results.json` de Playwright del
mismo conjunto de insumos y alcance `candidatos-si`:

```powershell
node tests/entrega-v137/consolidate.cjs --by-tool '.\target\karate-oficial-<id>.json' '..\retail-demo-frontend-alumnos\playwright-report\oficial\<id>\results.json'
```

Reemplaza ambos `<id>` por rutas reales. El comando es de solo lectura e imprime
JSON. Con `--by-tool`, produce una fila por CP y herramienta, con 45 filas para
43 CP únicos en el alcance final; CP-023 y CP-069 aparecen en ambos motores.
Sin la opción, agrupa por CP único. Conserva resultado, herramienta y riesgo de
cada variante de checkout. Si una variante válida falla, el grupo queda fallido;
si falta ejecutar alguna, no puede aprobar. El consolidado no acepta reportes de
instantáneas distintas ni transforma los antiguos CP-075/076 en resultados nuevos.

---

Desde la raíz de `retail-demo-backend-alumnos`, en PowerShell:

```powershell
npm.cmd run karate:oficial
```

Ejecuta **73 escenarios activos: 45 de componente y 28 de integración**.
No inicia Jest ni requiere levantar el backend manualmente. Requiere Node 22.20.0 (validado),
las dependencias del lockfile ya instaladas, Java y JBang con Karate **1.5.2**
en su caché. La ejecución es offline: no instala ni actualiza herramientas.

## Reporte y resultado

Cada ejecución crea e imprime rutas nuevas, incluso con aserciones fallidas:

- JSON saneado: `target/karate-oficial-<UTC>-<id>.json`.
- HTML nativo: `target/khtml-<id>/karate-summary.html`.
- Inventario: junto al JSON, con sufijo `.artifacts.json`.

Abre `karate-summary.html` en un navegador local. Conserva la carpeta completa:
sus enlaces abren features, escenarios, pasos y estados de fallo; Tags y Timeline siguen
siendo los informes nativos de Karate. El JSON enlaza cada caso a su escenario
HTML. No es un resumen HTML personalizado ni evidencia de una corrida anterior.

El resumen JSON saneado incluye manifiesto
por variante, CP o marcador `technical/noCP`, nivel, archivo, fuente preservada,
comando, resultados, duraciones, huellas SHA-256 y cierre de fixtures.

| Salida | Interpretación |
|---|---|
| `0` | Todos los escenarios seleccionados pasaron y el cierre fue verificado. |
| `1` | Una o más aserciones fallaron; JSON y HTML conservan sus resultados. |
| `2` | Bloqueo, selección inválida, escenario no ejecutado, cierre incompleto o HTML no verificable. |

El runner genera HTML nativo y JSON de Karate en un temporal privado. Conserva
solo el HTML saneado y sus recursos necesarios: no copia JSON crudos, logs HTTP,
volcados de classpath ni archivos auxiliares de Karate. El inventario registra
las rutas legibles, bytes y SHA-256 de HTML, recursos y JSON; informa custodia
local del usuario y eliminación del temporal y las copias sintéticas.

`showLog:false` y `printEnabled:false` omiten dumps HTTP; `showAllSteps:true`
conserva los pasos y sus estados. **No se conservan dumps HTTP ni stack traces
en el HTML**: el JSON mantiene los diagnósticos tipados, incluidos estados e
importes esperados/observados cuando están disponibles. Además se enmascaran credenciales, hashes, JWT, secretos del
controlador y PII sintética en los pasos y errores, incluidas representaciones
HTML/JS/JSON codificadas. No se ocultan estados, importes, aserciones ni fallos.
Se desactiva la telemetría y se impiden conexiones desde el informe. La revisión
comprueba valores reales/canarios, enlaces y conteos antes de conservar HTML;
si falla, lo retiene y registra la causa en JSON con salida `2`. Estas medidas
no son una garantía general de prevención de fuga de datos.

Los archivos saneados quedan solo en esta máquina, para el usuario; no se
publican ni sobrescriben. Un fallo de prerrequisito anterior al arranque puede
impedir crear un reporte: no equivale a una ejecución válida.

## Selección opcional

```powershell
npm.cmd run karate:oficial -- CP-027
npm.cmd run karate:oficial -- CP-050
npm.cmd run karate:oficial -- CP-051
npm.cmd run karate:oficial -- CP-033
npm.cmd run karate:oficial -- CP-068
npm.cmd run karate:oficial -- CP-069
npm.cmd run karate:oficial -- CP-072
npm.cmd run karate:oficial -- TECH.address-update
npm.cmd run karate:oficial -- CP-023 --report .\target\mi-reporte-nuevo.json
```

`--report` mantiene compatibilidad: exige una ruta JSON local nueva y una
carpeta existente. Sin ese argumento, el runner crea `target/` si hace falta.
Un selector de CP ejecuta todas sus variantes; CP-018 comparte una fila con
CP-017. `BASE_URL` se rechaza: no es un modo de conectar un ambiente externo.
La regresión técnica de dirección no tiene CP asignado.

### CP-033: acceso al pedido de otra cuenta

La prueba de integración usa dos clientes sintéticos distintos y un pedido
persistido del segundo. Primero autentica a la cuenta que no es propietaria
y comprueba que el dueño puede consultar el pedido exacto. Después exige
403 o 404 y un error sin datos del pedido para la otra cuenta, manteniendo
el JSON intacto. No se enumeran IDs ni se consultan datos reales.

El snapshot local del 9 de diciembre registra FAIL en CP-033 (HTTP 200 frente a403/404). El control del dueño y la persistencia preceden la aserción; las comprobaciones posteriores de cuerpo quedan sin ejecutar al primer fallo. La evidencia histórica local no se distribuye. Se conserva la discrepancia, sin modificar el criterio ni afirmar aceptación.

## Alcance y fuentes preservadas

- El manifiesto histórico conserva las **67 variantes migradas** y su
  comparación original Jest/Karate. La selección vigente usa 66 de ellas:
  **CP-045 está fuera de alcance por decisión del usuario**, no eliminado ni
  contado como aprobado. CP-074 también queda fuera de alcance. Seleccionarlos
  explícitamente devuelve salida `2`.
- Se agregan CP-068, CP-069 y la actualización parcial de dirección.
  Sus fuentes siguen en `tests/integracion/shipping/despacho-regional.feature`
  y `tests/integracion/addresses/addresses.v137.jest-baseline.cjs`.
- CP-050 y CP-051 se agregan directamente en Karate como casos de componente
  (matriz v1.37, R11): exigen HTTP 400, perfil sin cambios y cero escrituras.
  No tienen una contraparte migrada de Jest.
- CP-072 es un caso de componente nuevo (matriz v1.37, R11). Una compra
  previa de otro producto no habilita la reseña: exige rechazo, lista de
  reseñas intacta y cero llamadas a persistencia.
- Las fuentes migradas de Jest quedan con sufijo `.jest-baseline.cjs`.
- CP-033 es una integración nueva, no parte de la comparación histórica.
  Prepara dos cuentas sintéticas con sesión real y un pedido del propietario.
  El dueño debe leer ese pedido; la otra cuenta debe recibir 403 o 404 sin
  datos del pedido. Se verifica que la lectura no modifica el JSON.
  El comparador histórico `compare.cjs` sigue contrastando el lote original
  de 67; no afirma paridad de la selección vigente.
- Unitarias, contrato, demos docentes y E2E están fuera de este comando.

Se mantienen los oráculos originales, incluido **IVA del 19 %** aunque la
implementación local esté modificada. CP-027 conserva el rechazo esperado del
segundo uso de cupón. Despacho conserva $0 para Valparaíso y $5.000 para Temuco;
OpenAPI y código actuales difieren de esos valores. No se cambia una expectativa
para ocultar la contradicción ni se afirma que la cotización valide el cobro
final del checkout.

## Aislamiento y revisión

Componente ejecuta rutas reales con dobles de las dependencias del baseline;
integración ejecuta rutas, repositorios y persistencia reales en una copia de
`src` con JSON sintético por escenario. Algunas operaciones crean compras o
editan recursos únicamente en esa copia. Cada servidor escucha solo en
`127.0.0.1` con puerto temporal; el controlador privado y el escenario se cierran
y eliminan incluso si falla una aserción. No se carga `.env` ni el `data.json`
del repositorio. No se usa `/api/test/reset` sobre una instancia compartida.

Regresiones del harness, **sin Jest**:

```powershell
node --test tests/entrega-v137/harness.test.cjs tests/entrega-v137/fixtures.test.cjs tests/entrega-v137/native-report.test.cjs tests/entrega-v137/legacy-admin.test.cjs
```

Estas regresiones verifican selección, saneamiento, rutas nuevas, códigos de
salida, persistencia técnica y limpieza; no sustituyen la ejecución Karate ni
la revisión independiente o aceptación humana.

Control adicional del renderizador nativo real, offline y sin HTTP/backend:

```powershell
node --test tests/entrega-v137/native-control.test.cjs
```

Usa el mismo Karate 1.5.2 en caché mediante JBang. Incluye un fallo deliberado
y un paso omitido para comprobar que el HTML no los transforma en aprobados;
elimina todos sus reportes temporales al terminar.

## Preparación, trazabilidad y autorización

[tests/README.md](../README.md) contiene preparación Windows/POSIX, mapping CP/criterio/nivel/fuente y snapshot reproducible sin enlaces privados. La matriz v1.37 se identifica por SHA-256 `a2198300624d06f5043a0b256873cc00f0d5140a927310d00436dd607f4a84f8`; no se requiere ni publica el Excel privado.

La autorización y el operador no se heredan de sesiones anteriores: opcionalmente declara `QA_V137_AUTHORIZATION_REF` y `QA_V137_OPERATOR`; si faltan se registra `not-recorded`, nunca aprobación. Invocar el runner no establece permiso por sí mismo. Acuerda antes responsable, selección, datos sintéticos, custodia, retención y limpieza. El runner no sube archivos; quien lo ejecuta controla su distribución.

Validación del 9 de diciembre:73 ejecutados, 48 PASS/25 FAIL, 0 sin ejecutar, salida1 y limpieza verificada. CP-050/051 fueron ejecutados individualmente y en el lote:ambos FAIL (match de perfil inmutable), sin modificar su HTTP 400 esperado. La implementación IVA 21 se publica separadamente por decisión expresa; oráculos IVA 19 preservados. No es aprobación de entrega.
