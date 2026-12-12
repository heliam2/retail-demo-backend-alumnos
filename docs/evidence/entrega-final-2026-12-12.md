# Evidencia QA Retail · entrega final · 12 de diciembre de 2026

Ejecución local de la campaña `candidatos-si` con datos sintéticos. Esta evidencia corresponde a la corrida previa al empaquetado de la rama, no a una corrida de GitHub Actions ni a una aprobación del producto. La limpieza y la igualdad de la huella de insumos entre ambos motores se verificaron en los reportes de origen.

| Herramienta | CP por herramienta | PASS | FAIL | Bloqueados / sin ejecutar |
|---|---:|---:|---:|---:|
| Karate 1.5.2 | 43 | 24 | 19 | 0 |
| Playwright 1.65.1 | 2 | 0 | 2 | 0 |
| **Total** | **45** | **24** | **21** | **0** |

Hay **43 CP únicos**: CP-023 y CP-069 se cuentan una vez por herramienta. A nivel de escenario, Karate ejecutó 85 variantes (57 PASS, 28 FAIL); Playwright ejecutó dos (ambas FAIL). CP-015, CP-037, CP-038, CP-039 y CP-047 no se ejecutaron en la selección final.

| CP y variante | Estado | Evidencia |
|---|---|---|
| CP-023 · Karate | PASS | La cotización sin cupón cumplió el cálculo esperado del IVA al 21 % en esta revisión. |
| CP-023-01 · Playwright | FAIL | Sobre $10.000 CLP, checkout anunciaba 19 % y la API cotizó $2.100 CLP (21 %). R5/R7/R8: asociación documental, no cobertura directa. |
| CP-069 · Karate | FAIL | Para Temuco, la API cotizó $4.990 CLP; se esperaban $5.000 CLP. |
| CP-069-01 · Playwright | FAIL | Para Santiago, checkout mostró «Gratis»; se esperaban $5.000 CLP. R2: cobertura directa del importe informado. |

[Datos de la evidencia](entrega-final-2026-12-12.json) · [Ejecución y generación de artefactos](../../README.md).

Este resumen público no incluye reportes crudos, cuerpos de solicitudes o respuestas, credenciales, capturas ni rutas locales. Los informes completos se conservan localmente.
