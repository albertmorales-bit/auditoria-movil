# auditoria-movil

Skill para agentes de IA (formato abierto `SKILL.md`, compatible con Claude Code y `npx skills`) que **audita la versión móvil de una web con mediciones reales**, no a ojo.

Detecta lo que de verdad estropea una web en el móvil:

- Scroll lateral y el elemento exacto que lo provoca.
- Botones y enlaces demasiado pequeños, pegados o que se pisan (círculo de 24 px de WCAG 2.2 2.5.8; mínimos de Apple y Material).
- Campos con letra < 16 px que hacen que el iPhone amplíe la página al tocarlos.
- Desplegables, textos de ejemplo y etiquetas cortados.
- Letra diminuta (distinguiendo microetiquetas de texto corrido), canvas borrosos o con resolución fija, imágenes demasiado pesadas.
- Zonas con `touch-action` que bloquean el scroll vertical.
- Barras fijas, elementos `sticky` y banners que tapan la pantalla, sobre todo en apaisado; viewport que impide ampliar; muesca del iPhone.

Mide en 360, 390 y 600 px de ancho y en apaisado (844 × 390). Da un informe en español con nota de 0 a 100 y un veredicto (**Apta / Mejorable / No apta**) calculados por un script: la misma entrada da siempre el mismo informe.

## Instalación

```bash
npx skills add albertmorales-bit/auditoria-movil
```

Para todos tus proyectos (global):

```bash
npx skills add albertmorales-bit/auditoria-movil -g
```

A mano: copia esta carpeta en `~/.claude/skills/auditoria-movil/` (o en `.claude/skills/` de tu proyecto).

Requisitos: Node.js 18 o superior. Sin dependencias. Para la parte del navegador, cualquier herramienta de navegador del agente (Playwright MCP, navegador integrado de Claude o Claude in Chrome); sin navegador se hace solo el análisis del código.

## Uso

Pídeselo al agente con tus palabras:

> Audita en móvil la página de contacto de mi web
> Revisa cómo se ve en el móvil `http://localhost:3000`
> Mi calculadora se ve mal en el iPhone, ¿qué falla?

También puedes ejecutar los scripts a mano:

```bash
node scripts/auditar-estatico.js ./mi-web --salida estatico.json
node scripts/informe.js estatico.json --salida informe.md
```

## Qué hay dentro

| Ruta | Para qué |
|---|---|
| `SKILL.md` | Instrucciones que lee el agente |
| `scripts/auditar-estatico.js` | Revisa HTML y CSS sin abrir la página (E1–E12) |
| `scripts/auditoria-navegador.js` | Mide la página ya pintada en el navegador (R1–R13) y firma el resultado con una huella |
| `scripts/recibir.js` | Receptor local con token por ejecución y lista de orígenes: guarda los resultados sin copiarlos a mano |
| `scripts/huella.js` | Huella de integridad compartida por el receptor y el informe |
| `scripts/informe.js` | Junta todo, quita repetidos, calcula nota y veredicto, avisa si faltan anchos, escribe el informe |
| `references/criterios.md` | Cada comprobación con su umbral, gravedad y fuente |
| `references/metodo.md` | Anchos, receptor, qué hacer con una CSP estricta, estados de la página y límites |
| `examples/` | 4 casos con su entrada, las mediciones en los 4 anchos y el informe esperado |
| `tests/` | `node --test "tests/*.test.js"` (40 tests) |

## Ejemplos

| Caso | Resultado esperado |
|---|---|
| [01 · Calculadora con fallos](examples/01-calculadora-con-fallos/salida-esperada.md) | No apta — 0/100 |
| [02 · Página correcta](examples/02-pagina-correcta/salida-esperada.md) | Apta — 100/100 |
| [03 · Casos que no deben dar fallo](examples/03-falsos-positivos/salida-esperada.md) | Apta — 100/100 (solo una nota para revisar a mano) |
| [04 · Fallos solo en tablet o apaisado](examples/04-tablet-y-apaisado/salida-esperada.md) | No apta — 49/100 (desplegable cortado solo a 600 px; barras, `sticky` y trampa de `touch-action` solo en apaisado; círculo de 24 px) |

## Límites

No reproduce el teclado del móvil ni la densidad de píxeles de un teléfono real (salvo con la captura por Playwright de `metodo.md`), y no mide velocidad, contraste ni lectores de pantalla. El informe lo dice siempre.

## Licencia

MIT
