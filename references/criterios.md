# Criterios de la auditoría móvil

Cada comprobación tiene un identificador fijo. `E` = estática (lee HTML/CSS sin abrir la página). `R` = en el navegador (mide la página ya pintada). `X` = cruzada entre anchos.
Gravedad: **error** (rompe o impide usar la página en un móvil), **aviso** (molesta o se ve mal), **info** (revisar a mano; no resta nota).
En iOS 1 px CSS = 1 pt, así que los umbrales de Apple en pt se aplican tal cual en px.

## Estáticas (`scripts/auditar-estatico.js`)

El lector de CSS entiende comentarios, comillas, paréntesis (`url(...;...)`), reglas anidadas (`.a { .b {…} &:hover {…} @media (…) {…} }`) y `@media`/`@supports`/`@layer`/`@container`/`@scope` como condiciones. Salta `@keyframes`, `@font-face` y similares. Una regla cuenta como «de escritorio» si alguna de sus condiciones tiene `min-width` y no `max-width`.

Los tamaños se calculan como **intervalos** para un móvil de 360 px (1 rem = 1 em = 16 px; `vw` sobre 360 px): `clamp()`, `min()` y `max()` se resuelven; `%`, `calc()`, `var()` y `vh` cuentan como desconocidos. Solo se avisa cuando el resultado es seguro (todo el intervalo por encima o por debajo del umbral).

| Id | Qué detecta | Gravedad | Por qué importa | Fuente |
|---|---|---|---|---|
| E1 | Falta `<meta name="viewport">` o no lleva `width=device-width` | error | Sin él el móvil pinta la página a ~980 px y la encoge | MDN, *Viewport meta tag* |
| E2 | `user-scalable=no` o `maximum-scale` < 2 | error | Impide ampliar el texto al 200 % | WCAG 2.2, 1.4.4 (AA) |
| E2 | `maximum-scale` entre 2 y 4,9 | aviso | Lighthouse lo marca por debajo de 5 | Lighthouse *meta-viewport* (cifra pendiente de verificar: la página da 404) |
| E3 | `<input type="number">` sin `inputmode` | aviso | Con decimales con coma (es-ES) algunos teclados no ofrecen la coma. Mejor `type="text" inputmode="decimal"` | MDN, `inputmode` (la parte de los teclados no está medida en móviles reales) |
| E4 | `100vh` sin `dvh`/`svh`/`lvh` en la misma regla | aviso | La barra del navegador tapa el final | MDN, unidades `dvh` / `svh` |
| E5 | `:hover` (también `&:hover` anidado) fuera de `@media (hover: hover)` | info | En táctil el estado se queda «pegado» | MDN, media feature `hover` |
| E6 | `viewport-fit=cover` sin ningún `env(safe-area-inset-*)` | error | El contenido se mete bajo la muesca | MDN, `env()` |
| E7 | `position: fixed` con `bottom` (o `inset` con abajo distinto de `auto`) y sin `safe-area-inset-bottom`, si hay `viewport-fit=cover` | aviso | La barra queda bajo la barra de inicio del iPhone | MDN, `env()` |
| E8 | `<img>` sin `width` y `height` (ni `aspect-ratio` en línea) | aviso | La página «salta» al cargar (CLS) | web.dev, *Optimize CLS* |
| E9 | `width`/`min-width` seguro > 360 px fuera de reglas de escritorio. Se buscan en el HTML del proyecto los elementos que usan el selector: si todos están dentro de un contenedor con `overflow-x` (o `overflow`) `auto`/`scroll`, no hay hallazgo; si son `table`, `pre` o `code` sin ese contenedor, info; si no, aviso. El nombre de la clase no cuenta | aviso / info | Scroll lateral en un Android de 360 px | WCAG 2.2, 1.4.10 (AA, 320 px) |
| E10 | `font-size` (o el tamaño dentro del atajo `font`) seguro < 11 px fuera de reglas de escritorio | aviso | Por debajo del mínimo de Apple | Apple HIG, *Accessibility* (mínimo 11 pt en iOS) |
| E11 | `overflow-x: hidden` o `clip` en `html`/`body` | info | Oculta el scroll lateral en vez de arreglarlo; con `hidden` rompe `position: sticky` | MDN, `position: sticky` |
| E12 | Falta `<meta name="theme-color">` | info | La barra del navegador no toma el color de la marca | MDN, `theme-color` |

## En el navegador (`scripts/auditoria-navegador.js`)

| Id | Qué detecta | Gravedad | Umbral | Fuente |
|---|---|---|---|---|
| R1 | Elementos que salen por la derecha o la izquierda (solo los más externos) | error | > 1 px fuera | WCAG 2.2, 1.4.10 |
| R2a | Objetivo pequeño (< 24 px de lado) cuyo **círculo de 24 px de diámetro**, centrado en su caja, corta otro objetivo o el círculo de otro objetivo pequeño | error | radio 12 px, corte estricto (tocar no cuenta) | WCAG 2.2, 2.5.8 (AA), excepción de separación |
| R2b | Objetivo < 28 px de lado (y no falla R2a) | aviso | 28 px | Apple HIG: tamaño mínimo de control en iOS, 28×28 pt |
| R2b | Objetivo entre 28 y 44 px de lado | info | 44 px | Apple HIG: tamaño por defecto 44×44 pt; WCAG 2.5.5 (AAA); Material 48×48 dp |
| R2c | Dos objetivos que se pisan | error | intersección > 1 px | — |
| R3 | Campo de formulario con letra < 16 px | error | 16 px | Comportamiento de Safari en iOS (amplía al tocar; no es norma escrita) |
| R4a | Texto corrido < 11 px | error | 11 px | Apple HIG: mínimo 11 pt en iOS |
| R4b | Texto corrido < 14 px en `p`, `li`, `td`, `dd`, `blockquote` o de 40 caracteres o más | aviso | 14 px | Criterio propio (legibilidad); Apple usa 17 pt por defecto |
| R4c | Microetiqueta < 11 px | aviso | 11 px | Apple HIG: mínimo 11 pt |
| R5a | Texto recortado sin «…» | error | 1 px | — |
| R5b | Texto recortado con «…» | aviso | 1 px | — |
| R5c | Desplegable cuyo texto elegido no cabe | error | ancho útil − 24 px de flecha | — |
| R5d | Alguna opción del desplegable no cabe | aviso | ídem | — |
| R5e | `placeholder` que no cabe | aviso | ídem | — |
| R6 | Elementos `fixed` que tapan la pantalla | aviso > 25 %, error > 40 % | área visible | Criterio propio |
| R7a / R7b | Canvas borroso / encogido | aviso | proporción < 0,9 / > 2 | — |
| R8a / R8b | Imagen sobredimensionada / borrosa | aviso | > 2,5 / < 0,7 × ancho × DPR | — |
| R9 | Viewport leído de la página cargada | error | — | WCAG 2.2, 1.4.4 |
| R10 | Contenedor con desplazamiento horizontal | info | — | Revisar a mano |
| R11 | `touch-action` que no deja desplazar en vertical (`none`, `pan-x`, `pinch-zoom`…) | **error (trampa)** si es `html`/`body` o si la zona mide más que la pantalla menos 48 px en ancho **y** en alto: al hacer scroll llega a llenarla sin dejar una franja de 48 px donde poner el dedo. **Aviso** si mide ≥ 50 % del ancho y ≥ 25 % del alto pero deja esa franja | 48 px | MDN, `touch-action` (`auto`, `manipulation` y `pan-y` permiten el desplazamiento vertical); franja = objetivo táctil de 48 dp de Material |
| R12 | Elementos `sticky` que tapan la pantalla al quedarse pegados | aviso > 20 %, error > 35 % | área al quedarse pegados | Criterio propio (umbrales más bajos que R6 porque se suman a los fijos) |
| R13 | Dos controles de formulario a menos de 8 px en la misma fila o columna, cuando alguno mide < 44 px en esa dirección | aviso | 8 px | Material Design 3: «targets separated by 8dp of space or more» |

**Microetiqueta**: texto de 12 caracteres o menos y 2 palabras o menos («29N», «NUEVO», «Paso 1»). El resto es **texto corrido**.

**R12** solo cuenta un `sticky` que se pega a la pantalla (no dentro de un contenedor con scroll propio), con `top` o `bottom` definidos y cuyo padre mide al menos su alto más un 25 % de la pantalla (si no, apenas llega a quedarse pegado).

## Cruzadas (`scripts/informe.js`)

| Id | Qué detecta | Gravedad |
|---|---|---|
| X1 | Canvas con la misma resolución interna en dos anchos distintos | aviso |

## Excepciones que se aplican (para no dar falsos positivos)

- **R2**: enlaces dentro de un párrafo con más texto (excepción *inline* de 2.5.8). Casillas y radios se miden junto con su `<label>`. Un objetivo fijo y uno que se desplaza no se comparan.
- **R1**: elementos `position: fixed` y lo que está dentro de un contenedor con scroll lateral propio.
- **R11**: solo se informa del elemento más externo con el bloqueo.
- **Todas las R**: elementos invisibles (`display: none`, `visibility: hidden`, `opacity: 0`, ≤ 1 px, fuera del documento, dentro de un `<details>` cerrado).

## Puntuación (determinista)

Un hallazgo se identifica por regla, lugar (`archivo:línea` o selector) y gravedad. El mismo fallo en varios anchos cuenta una vez y lista esos anchos. Si en unos anchos es error y en otros aviso, salen dos hallazgos, cada uno con sus anchos: nunca se eleva a error en todos.

Por cada regla y gravedad, con n hallazgos distintos:

- **error**: 8 puntos por el primero y 4 por cada uno más, con tope de 20 por regla.
- **aviso**: 3 por el primero y 1 por cada uno más, con tope de 8 por regla.
- **info**: 0.

Nota = máx(0, 100 − suma). La primera aparición pesa más porque es la que demuestra que el fallo existe; las siguientes suelen ser el mismo patrón repetido.

Veredicto:

- **No apta**: nota < 60, o algún error de R1, R3, R9, R11 o E1 (scroll lateral, zoom de iOS, viewport, trampa de scroll vertical) en cualquier ancho. Un R11 que solo es aviso no bloquea.
- **Apta**: nota ≥ 85 y ningún error.
- **Mejorable**: el resto.
- Se marca **(provisional)** si falta alguno de los anchos obligatorios (360, 390, 600 y 844 apaisado, con 20 px de tolerancia por barras de scroll).

## Integridad

Cada resultado del navegador lleva `control`: huella FNV-1a de 32 bits del JSON sin ese campo. `informe.js` y `recibir.js` rechazan un JSON cuya huella no coincide (detecta errores al copiar a mano; no es una firma de seguridad).

## Fuentes comprobadas el 1 de diciembre de 2026

- WCAG 2.2: [2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), [2.5.5](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html), [1.4.10](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html), [1.4.4](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html).
- [Apple HIG, Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility): iOS, control por defecto 44×44 pt y mínimo 28×28 pt; texto por defecto 17 pt y mínimo 11 pt.
- [Material Design 3, Accessibility designing](https://m3.material.io/foundations/designing/structure): objetivos de al menos 48×48 dp; «targets separated by 8dp of space or more».
- [MDN, touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action).
- Sin verificar: el umbral de 5 de Lighthouse para `maximum-scale`.
