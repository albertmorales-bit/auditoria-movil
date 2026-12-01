# Método: cómo medir en el navegador

## Anchos que se miden

| Ancho × alto | Representa | ¿Obligatorio? |
|---|---|---|
| 360 × 780 | Android pequeño (el ancho más común en Android) | Sí |
| 390 × 844 | iPhone 12–15 | Sí |
| 600 × 900 | Tablet pequeña / plegable: donde muchos diseños pasan a dos columnas | Sí |
| 844 × 390 | Móvil en apaisado: poca altura, barras fijas y `sticky` tapan más | Sí |
| 375 × 812 | iPhone mini / SE grande | Configurable |
| 768 × 1024 | Tablet vertical | Configurable |
| 412 × 915 | Pixel / Samsung grande | Configurable |

`informe.js` comprueba que estén los cuatro obligatorios (con 20 px de tolerancia, porque un navegador de escritorio resta la barra de scroll a partir de 768 px) y, si falta alguno, marca el veredicto como **provisional**.

Tras redimensionar, **recarga la página** antes de medir: muchas webs deciden su diseño móvil al cargar.

## Receptor local (`scripts/recibir.js`)

```bash
node SKILL_DIR/scripts/recibir.js <carpeta-temporal> --puerto 8399 --origen https://la-web-auditada.com
```

- Imprime un **token** aleatorio de esta ejecución. Todas las peticiones lo llevan en `?t=<token>`; sin él responde 403.
- `--origen` (se puede repetir) limita los orígenes que pueden enviar resultados. Úsalo siempre que sepas qué web auditas. Sin `--origen` acepta cualquier origen que traiga el token.
- Solo escucha en 127.0.0.1. Solo guarda nombres `^[a-z0-9_-]+\.json$`, de 2 MB como máximo, con JSON de auditoria-movil y huella válida.

En la página, para cada ancho:

```js
const T = '<token>';
const src = await fetch('http://localhost:8399/auditoria-navegador.js?t=' + T).then((x) => x.text());
const r = (0, eval)('(' + src + ')')();
await fetch('http://localhost:8399/movil-600.json?t=' + T, { method: 'POST', body: JSON.stringify(r) }).then((x) => x.status);
```

Nombres recomendados: `movil-360.json`, `movil-390.json`, `movil-600.json`, `movil-844-apaisado.json`, y el estado al final (`movil-390-menu.json`).

## Si la web tiene una CSP estricta

**Cómo se nota.** El `fetch` a `127.0.0.1` falla con `TypeError: Failed to fetch` y la consola dice que viola la directiva `connect-src`, o `eval` falla con `EvalError` por falta de `'unsafe-eval'` en `script-src`. No toques la CSP de la web para auditarla. Usa una de estas tres vías, en este orden:

**A. Pegar la función en la herramienta del navegador.** Muchas herramientas evalúan el código a través del protocolo de depuración del navegador (DevTools), y entonces la CSP de la página no bloquea ese código. Pega el contenido de `scripts/auditoria-navegador.js` tal cual:

| Herramienta | Redimensionar | Ejecutar |
|---|---|---|
| Playwright MCP (`browser_*`) | `browser_resize` | `browser_evaluate` con `function` = contenido del archivo |
| Navegador integrado de Claude | `resize_window` | `javascript_tool` con `text` = `JSON.stringify((` + contenido + `)())` |
| Claude in Chrome | `resize_window` | igual que el anterior |

Guarda la cadena devuelta en el archivo **sin modificarla**. Si al generar el informe sale «la huella no coincide», el JSON se copió mal: vuelve a medir, no lo arregles a mano. Si la herramienta también da `EvalError`, pasa a B.

**B. Captura automatizada con Playwright en Node (sin copiar nada a mano).** Requiere que el usuario tenga Playwright instalado; no es una dependencia de esta skill. `bypassCSP` desactiva la CSP solo en ese navegador de prueba y el resultado se escribe directamente en disco. `deviceScaleFactor: 3` da además una densidad de píxeles de móvil real (mejora R7 y R8):

```js
// node captura.mjs https://la-web.com carpeta-salida
import { chromium } from 'playwright';
import fs from 'node:fs';
const [url, salida] = process.argv.slice(2);
const src = fs.readFileSync(new URL('./auditoria-navegador.js', import.meta.url), 'utf8');
const navegador = await chromium.launch();
for (const [w, h] of [[360, 780], [390, 844], [600, 900], [844, 390]]) {
  const ctx = await navegador.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, bypassCSP: true });
  const pagina = await ctx.newPage();
  await pagina.goto(url, { waitUntil: 'networkidle' });
  const r = await pagina.evaluate(`(${src})()`);
  fs.writeFileSync(`${salida}/movil-${w}${w > h ? '-apaisado' : ''}.json`, JSON.stringify(r, null, 2));
  await ctx.close();
}
await navegador.close();
```

**C. Consola de DevTools del usuario.** Si no hay ninguna herramienta de navegador: el usuario abre la consola (F12), pega la función seguida de `copy(JSON.stringify((...)()))`, y pega el portapapeles en el archivo. La huella detecta cualquier error al pegar.

## Opciones de la función

`{ max: 12 }`: máximo de ejemplos por comprobación (de 1 a 50; por defecto 12). El total real se guarda siempre en `totales`.

## Estados de la página que hay que medir

Una sola medición en la carga inicial no basta si la página tiene:

1. **Menú de móvil**: ábrelo (clic en el botón de menú) y vuelve a medir.
2. **Formulario**: mide vacío y después con un error de validación visible (envía vacío).
3. **Calculadora**: mide después de calcular, porque los resultados y gráficos aparecen entonces.
4. **Banner de cookies**: mide con él visible (es lo primero que ve el usuario) y después de cerrarlo.

## Limitaciones conocidas (dilas siempre en el informe)

- `devicePixelRatio`: cambiar el tamaño de la ventana no cambia la densidad de píxeles. R7 y R8 usan la del navegador de la prueba (la vía B usa 3).
- El teclado del móvil, el gesto de «tirar para recargar», la barra del navegador que se esconde y el zoom al tocar campos **no se pueden reproducir** en un navegador de escritorio. R3 detecta la causa del zoom, no el zoom.
- R12 mide los `sticky` en su posición de carga; uno que solo aparece al hacer scroll (cabecera que se encoge, por ejemplo) puede medir distinto.
- El rendimiento en una red móvil lenta no se mide aquí.
- Contraste de color y lectores de pantalla: fuera del alcance (hay skills de accesibilidad para eso).

## Comprobación manual mínima (si el usuario tiene un móvil a mano)

Pídele estos 5 gestos y que te diga qué ve: 1) abrir la página y deslizar a los lados; 2) tocar un campo de texto (¿se amplía la pantalla?); 3) abrir el menú; 4) girar el móvil; 5) deslizar en vertical empezando sobre mapas, gráficos o carruseles.
