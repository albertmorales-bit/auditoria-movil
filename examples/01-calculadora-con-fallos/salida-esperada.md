# Auditoría móvil

**Página:** http://localhost:8342/examples/01-calculadora-con-fallos/entrada/index.html  
**Código revisado:** 2 archivos  
**Anchos medidos:** 360 px, 390 px, 600 px, 829 px apaisado

## Resultado: No apta — 0/100

9 errores · 14 avisos · 7 para revisar a mano

## Errores (rompen o impiden usar la página en el móvil)

| Id | Dónde | Qué pasa | En |
|---|---|---|---|
| E2 | `index.html:5` | maximum-scale=1 impide ampliar al 200 % (WCAG 1.4.4). | código |
| E6 | `index.html:5` | viewport-fit=cover sin ningún env(safe-area-inset-*): el contenido se mete bajo la muesca. | código |
| R1 | `body > main > div.tabla-fija` («Cuota mensual estimada: 1.054,23 €») | Se sale 84 px del ancho de pantalla (360 px): provoca scroll lateral. | 360 px, 390 px |
| R3 | `form.calc > div.field-row:nth-of-type(1) > label:nth-of-type(1) > input` («250000») | Letra del campo a 14 px: Safari en iOS amplía la página al tocarlo (necesita ≥ 16 px). | 360 px, 390 px, 600 px, 829 px apaisado |
| R3 | `form.calc > div.field-row:nth-of-type(1) > label:nth-of-type(2) > select` («Madrid (ITP 6 %)») | Letra del campo a 14 px: Safari en iOS amplía la página al tocarlo (necesita ≥ 16 px). | 360 px, 390 px, 600 px, 829 px apaisado |
| R3 | `main > form.calc > label > input` («Número de años del préstamo hipotecario») | Letra del campo a 14 px: Safari en iOS amplía la página al tocarlo (necesita ≥ 16 px). | 360 px, 390 px, 600 px, 829 px apaisado |
| R4a | `body > footer.pie` («© 2026 Ejemplo · Aviso legal · Privacidad») | Texto a 10 px: por debajo del mínimo de Apple (11 pt), ilegible en un móvil. | 360 px, 390 px, 600 px, 829 px apaisado |
| R5c | `form.calc > div.field-row:nth-of-type(1) > label:nth-of-type(2) > select` («Madrid (ITP 6 %)») | El desplegable corta la opción elegida «Madrid (ITP 6 %)». | 360 px, 390 px |
| R6 | `(página)` | Los elementos fijos tapan el 42 % de la pantalla. | 600 px, 829 px apaisado |

## Avisos (molestan o se ven mal)

| Id | Dónde | Qué pasa | En |
|---|---|---|---|
| E3 | `index.html:19` | type="number" sin inputmode: con decimales con coma, algunos teclados no la ofrecen. Mejor type="text" inputmode="decimal". | código |
| E4 | `styles.css:3` | 100vh sin alternativa en dvh/svh: en el móvil la barra del navegador tapa el final. | código |
| E7 | `styles.css:15` | Barra fija abajo sin env(safe-area-inset-bottom): queda bajo la barra de inicio del iPhone. | código |
| E8 | `index.html:12` | <img> sin width y height: la página salta al cargar la imagen (CLS). | código |
| E9 | `styles.css:11` | width: 420 px en un móvil de 360 px, fuera de @media (min-width): provoca scroll lateral. | código |
| E10 | `styles.css:14` | font-size: 10px = 10 px en móvil: por debajo del mínimo de Apple (11 pt). | código |
| R2b | `body > div.barra-fija:nth-of-type(1) > button` («Ver detalle») | Objetivo de 79×21 px: por debajo del mínimo de Apple (28 pt). | 360 px, 390 px, 600 px, 829 px apaisado |
| R2b | `body > div.cookies:nth-of-type(2) > button` («Aceptar») | Objetivo de 62×21 px: por debajo del mínimo de Apple (28 pt). | 360 px, 390 px, 600 px, 829 px apaisado |
| R4b | `body > main > p.etiqueta` («Resultado orientativo según los datos introducidos en el for») | Texto de lectura a 13 px: cansa en móvil (recomendado ≥ 14 px). | 360 px, 390 px, 600 px, 829 px apaisado |
| R6 | `(página)` | Los elementos fijos tapan el 40 % de la pantalla. | 360 px, 390 px |
| R7a | `canvas#grafico` | Canvas borroso: dibuja a 900 px y se muestra a 1200 px reales. | 600 px |
| R13 | `main > form.calc > div.pasos:nth-of-type(2) > button.mini:nth-of-type(1)` («−») | Separado 2 px de otro control (Material recomienda ≥ 8 dp entre objetivos). | 360 px, 390 px, 600 px, 829 px apaisado |
| R13 | `main > form.calc > label > input` («Número de años del préstamo hipotecario») | Separado 0 px de otro control (Material recomienda ≥ 8 dp entre objetivos). | 360 px, 390 px, 600 px, 829 px apaisado |
| X1 | `canvas#grafico` | El canvas dibuja siempre a 900 px aunque en pantalla mida 360 / 390 / 600 / 829 px: resolución fija que se escala (letra diminuta en móvil). | 360 px, 390 px, 600 px, 829 px apaisado |

## Para revisar a mano

| Id | Dónde | Qué pasa | En |
|---|---|---|---|
| E5 | `styles.css:10` | 1 regla(s) :hover fuera de @media (hover: hover): en táctil el estado se queda pegado. Líneas: 10. | código |
| E12 | `index.html:1` | Falta <meta name="theme-color">: la barra del navegador no toma el color de la marca. | código |
| R2b | `form.calc > div.field-row:nth-of-type(1) > label:nth-of-type(1) > input` («250000») | Objetivo de 196.9×36 px: por debajo de 44 px (Apple por defecto, WCAG 2.5.5 AAA). | 360 px, 390 px, 600 px, 829 px apaisado |
| R2b | `form.calc > div.field-row:nth-of-type(1) > label:nth-of-type(2) > select` («Madrid (ITP 6 %)») | Objetivo de 123.1×36 px: por debajo de 44 px (Apple por defecto, WCAG 2.5.5 AAA). | 360 px, 390 px, 600 px, 829 px apaisado |
| R2b | `main > form.calc > div.pasos:nth-of-type(2) > button.mini:nth-of-type(1)` («−») | Objetivo de 28×28 px: por debajo de 44 px (Apple por defecto, WCAG 2.5.5 AAA). | 360 px, 390 px, 600 px, 829 px apaisado |
| R2b | `main > form.calc > div.pasos:nth-of-type(2) > button.mini:nth-of-type(2)` («+») | Objetivo de 28×28 px: por debajo de 44 px (Apple por defecto, WCAG 2.5.5 AAA). | 360 px, 390 px, 600 px, 829 px apaisado |
| R2b | `main > form.calc > label > input` («Número de años del préstamo hipotecario») | Objetivo de 328×36 px: por debajo de 44 px (Apple por defecto, WCAG 2.5.5 AAA). | 360 px, 390 px, 600 px, 829 px apaisado |

## Lo que esta auditoría no comprueba

- El teclado del móvil, el zoom real al tocar campos y la barra del navegador que se esconde (solo se detecta la causa).
- La densidad de píxeles de un móvil real si el navegador de la prueba era de escritorio (afecta a R7 y R8).
- Velocidad en red móvil, contraste de color y lectores de pantalla.

_Nota calculada con scripts/informe.js: por cada regla, un error resta 8 y cada error más 4 (tope 20); un aviso resta 3 y cada aviso más 1 (tope 8)._
