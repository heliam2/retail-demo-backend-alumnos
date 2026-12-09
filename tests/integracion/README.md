# Integración del backend

Desde la raíz del backend:

```powershell
npm.cmd run karate:oficial
```

Incluye **28 escenarios de integración** y 45 de componente. No inicia Jest ni
requiere `npm run dev`: el [ejecutor oficial](../entrega-v137/README.md) prepara
servidor, repositorios reales y JSON sintético propio por escenario. Requiere
Node, dependencias instaladas y Java/JBang con Karate 1.5.2 en caché.

La evidencia saneada queda en `target/karate-oficial-<UTC>-<id>.json`, y HTML nativo saneado persistente. Salidas: `0` pasa todo, `1` aserciones fallidas, `2` ejecución no
válida o cierre incompleto. Los datos y servidores temporales se eliminan;
los reportes saneados se conservan solo localmente para el usuario.

## Selección por caso

```powershell
npm.cmd run karate:oficial -- CP-024
npm.cmd run karate:oficial -- CP-025
npm.cmd run karate:oficial -- CP-026
npm.cmd run karate:oficial -- CP-068
npm.cmd run karate:oficial -- CP-069
npm.cmd run karate:oficial -- TECH.address-update
```

CP-068/069 verifican cotización, no cobro final del checkout. Conservan los
valores de la matriz ($0/$5.000), aunque OpenAPI y código actuales difieren.
La actualización de dirección es una regresión técnica **sin CP**: verifica
respuesta y persistencia de la calle nueva sin cambiar los demás campos.
CP-045 y CP-074 están fuera de alcance; sus fuentes no se eliminaron.

## Qué define este nivel

Ruta → repository → `db.js` → `data.json`, todos reales. Un doble no puede
probar persistencia, cálculo real ni ausencia de efectos secundarios.
Cada escenario comienza con un fixture sintético independiente; no necesita
resetear un servidor compartido. Las operaciones de compra o edición solo
afectan la copia descartable creada por el runner.

## Fuentes históricas y demos, fuera de la entrega activa

Las features activas están en `tests/entrega-v137/integracion/`. Aquí se
conservan los baselines `.jest-baseline.cjs`, la feature original de despacho
y los ejemplos de `demo-clase11/`. El lanzador docente `npm.cmd run karate -- ...`
es una vía distinta y puede exigir una instancia de prueba preparada
manualmente. No usarlo contra datos reales o compartidos.
