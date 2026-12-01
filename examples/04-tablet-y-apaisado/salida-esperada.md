# Auditoría móvil

**Página:** http://localhost:8342/examples/04-tablet-y-apaisado/entrada/index.html  
**Código revisado:** 1 archivo  
**Anchos medidos:** 360 px, 390 px, 600 px, 829 px apaisado

## Resultado: No apta — 49/100

4 errores · 7 avisos · 2 para revisar a mano

## Errores (rompen o impiden usar la página en el móvil)

| Id | Dónde | Qué pasa | En |
|---|---|---|---|
| R2a | `body > main > div.acciones:nth-of-type(4) > button.icono:nth-of-type(2)` («Ayuda») | Objetivo de 20×20 px: su círculo de 24 px corta otro objetivo (WCAG 2.5.8). | 360 px, 390 px, 600 px, 829 px apaisado |
| R5c | `main > div.fila:nth-of-type(1) > label:nth-of-type(2) > select` («Comunidad Valenciana (ITP 9 %)») | El desplegable corta la opción elegida «Comunidad Valenciana (ITP 9 %)». | 600 px |
| R6 | `(página)` | Los elementos fijos tapan el 43 % de la pantalla. | 829 px apaisado |
| R11 | `body > main > div.mapa:nth-of-type(6)` («Mapa de precios») | touch-action: none en una zona de 797×360 px que puede llenar la pantalla: el usuario se queda sin sitio para desplazarse en vertical. | 829 px apaisado |

## Avisos (molestan o se ven mal)

| Id | Dónde | Qué pasa | En |
|---|---|---|---|
| E10 | `index.html:12` | font-size: 10px = 10 px en móvil: por debajo del mínimo de Apple (11 pt). | código |
| R2b | `body > main > div.suelto:nth-of-type(5) > button.icono` («Información») | Objetivo de 20×20 px: por debajo del mínimo de Apple (28 pt). | 360 px, 390 px, 600 px, 829 px apaisado |
| R4c | `body > header.cabecera > span.insignia` («NUEVO») | Microetiqueta a 10 px: por debajo del mínimo de Apple (11 pt). | 360 px, 390 px, 600 px, 829 px apaisado |
| R11 | `body > main > div.mapa:nth-of-type(6)` («Mapa de precios») | touch-action: none en una zona de 328×360 px: el scroll vertical no arranca si el gesto empieza ahí (queda sitio fuera para desplazarse). | 360 px, 390 px, 600 px |
| R12 | `(página)` | Los elementos sticky tapan el 30 % de la pantalla al quedarse pegados (más 43 % de elementos fijos). | 829 px apaisado |
| R13 | `body > main > div.acciones:nth-of-type(4) > button.grande:nth-of-type(1)` («Calcular») | Separado 1 px de otro control (Material recomienda ≥ 8 dp entre objetivos). | 360 px, 390 px, 600 px, 829 px apaisado |
| R13 | `body > main > div.rango:nth-of-type(3) > input:nth-of-type(1)` («Desde») | Separado 4 px de otro control (Material recomienda ≥ 8 dp entre objetivos). | 360 px, 390 px, 600 px, 829 px apaisado |

## Para revisar a mano

| Id | Dónde | Qué pasa | En |
|---|---|---|---|
| R2b | `body > main > div.rango:nth-of-type(3) > input:nth-of-type(1)` («Desde») | Objetivo de 328×40 px: por debajo de 44 px (Apple por defecto, WCAG 2.5.5 AAA). | 360 px, 390 px, 600 px, 829 px apaisado |
| R2b | `body > main > div.rango:nth-of-type(3) > input:nth-of-type(2)` («Hasta») | Objetivo de 328×40 px: por debajo de 44 px (Apple por defecto, WCAG 2.5.5 AAA). | 360 px, 390 px, 600 px, 829 px apaisado |

## Lo que esta auditoría no comprueba

- El teclado del móvil, el zoom real al tocar campos y la barra del navegador que se esconde (solo se detecta la causa).
- La densidad de píxeles de un móvil real si el navegador de la prueba era de escritorio (afecta a R7 y R8).
- Velocidad en red móvil, contraste de color y lectores de pantalla.

_Nota calculada con scripts/informe.js: por cada regla, un error resta 8 y cada error más 4 (tope 20); un aviso resta 3 y cada aviso más 1 (tope 8)._
