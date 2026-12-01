# Auditoría móvil

**Página:** http://localhost:8342/examples/03-falsos-positivos/entrada/index.html  
**Código revisado:** 1 archivo  
**Anchos medidos:** 360 px, 390 px, 600 px, 829 px apaisado

## Resultado: Apta — 100/100

0 errores · 0 avisos · 1 para revisar a mano

## Para revisar a mano

| Id | Dónde | Qué pasa | En |
|---|---|---|---|
| R10 | `main#principal > div.tabla:nth-of-type(1)` («Año Cuota Intereses Capital Pendiente 1 12.650 € 7.312 € 5.3») | Contenedor que se desliza en horizontal: confirma a mano que se nota (sombra, flecha, fila cortada). | 360 px, 390 px, 600 px |

## Lo que esta auditoría no comprueba

- El teclado del móvil, el zoom real al tocar campos y la barra del navegador que se esconde (solo se detecta la causa).
- La densidad de píxeles de un móvil real si el navegador de la prueba era de escritorio (afecta a R7 y R8).
- Velocidad en red móvil, contraste de color y lectores de pantalla.

_Nota calculada con scripts/informe.js: por cada regla, un error resta 8 y cada error más 4 (tope 20); un aviso resta 3 y cada aviso más 1 (tope 8)._
