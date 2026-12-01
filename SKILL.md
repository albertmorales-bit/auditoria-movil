---
name: auditoria-movil
description: Auditoría especializada de cómo se ve y se usa una web en el móvil (vertical, apaisado y tablet pequeña), medida con scripts (no a ojo) - scroll lateral, botones pequeños o pegados (círculo de 24 px de WCAG 2.5.8), campos que hacen zoom en iPhone, desplegables y textos cortados, letra diminuta, scroll bloqueado por touch-action, barras fijas y sticky que tapan, canvas borrosos, viewport y zonas seguras. Úsala cuando pidan auditar, revisar o comprobar la versión móvil o responsive de una página o proyecto web ("se ve mal en el móvil", "revisa en móvil", "mobile audit", "responsive check"). No es para construir ni rediseñar.
---

# Auditoría móvil

Auditas la versión móvil de una web. **Los scripts miden; tú solo interpretas y explicas.** Nunca estimes un tamaño, una nota o un veredicto: salen de `scripts/`.

## Reglas

- Solo lectura sobre el proyecto auditado. Escribe los JSON e informes en una carpeta temporal o donde diga el usuario, nunca dentro del código auditado.
- Cada fallo del informe va con su prueba: `archivo:línea` o selector + medida. Si un script no se pudo ejecutar, dilo y no rellenes ese hueco.
- Explica cada fallo en una frase llana (qué ve el usuario en su móvil), no en jerga.
- Consulta `references/criterios.md` solo si necesitas justificar un umbral o una excepción; `references/metodo.md` solo para el paso 2.

## Flujo

`SKILL_DIR` = la carpeta de este archivo. Requiere Node ≥ 18.

### 1. Código (si hay archivos locales)

```bash
node SKILL_DIR/scripts/auditar-estatico.js <carpeta-o-archivos> --salida <tmp>/estatico.json
```

### 2. Navegador (si la página se puede abrir: URL o servidor local)

1. Arranca el receptor en segundo plano: `node SKILL_DIR/scripts/recibir.js <tmp> --puerto 8399 --origen <origen de la web>`. Lee el **token** que imprime: va en todas las peticiones.
2. Para cada ancho obligatorio, **360 × 780, 390 × 844, 600 × 900 y 844 × 390 (apaisado)**: redimensiona, **recarga** y ejecuta en la página (cambia el nombre del archivo según el ancho):
   ```js
   const T = '<token>';
   const src = await fetch('http://localhost:8399/auditoria-navegador.js?t=' + T).then(x => x.text());
   const r = (0, eval)('(' + src + ')')();
   await fetch('http://localhost:8399/movil-600.json?t=' + T, { method: 'POST', body: JSON.stringify(r) }).then(x => x.status)
   ```
   375 × 812 y 768 × 1024 son opcionales. Si la web tiene una CSP que bloquea `127.0.0.1` o `eval`, sigue `references/metodo.md`, «Si la web tiene una CSP estricta».
3. Si hay menú de móvil, formulario, calculadora o banner de cookies, mide también esos estados (`references/metodo.md`, «Estados»).

Si no hay ningún navegador disponible, sigue solo con el paso 1 y dilo en el informe.

### 3. Informe

```bash
node SKILL_DIR/scripts/informe.js <tmp>/*.json --salida <tmp>/informe-movil.md
```

Si dice «la huella no coincide», un JSON se modificó o se copió mal: vuelve a medir ese ancho, no lo corrijas a mano.

Devuelve al usuario: veredicto y nota (tal cual los da el script, incluido «provisional» si faltan anchos), los errores con una frase de arreglo concreta cada uno, los avisos agrupados y la sección «Lo que esta auditoría no comprueba». Si hay hallazgos `info`, revísalos tú con una captura antes de mencionarlos.

## Antes de dar por buena la auditoría

- Para un hallazgo dudoso (posible falso positivo), haz una captura a ese ancho y compruébalo; si es falso, dilo y explica por qué en vez de borrarlo en silencio.
- No propongas rediseños: solo el arreglo mínimo de cada fallo (p. ej. `font-size: 16px` en los campos, `min-height: 44px`, `grid-template-columns: 1fr` por debajo de 480 px).
