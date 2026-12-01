// Tests del análisis estático y del informe. Ejecutar: node --test "tests/*.test.js"
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { auditar, intervalo, tamanoDeFont, bottomDeInset } = require('../scripts/auditar-estatico.js');
const { combinar, puntuar, markdown, validar, penalizacion } = require('../scripts/informe.js');
const { calcularHuella } = require('../scripts/huella.js');

const ej = (n) => path.join(__dirname, '..', 'examples', n);
const EJEMPLOS = ['01-calculadora-con-fallos', '02-pagina-correcta', '03-falsos-positivos', '04-tablet-y-apaisado'];
const ids = (r) => r.hallazgos.map((h) => h.id).sort();
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'am-'));
const cssEn = (dir, nombre, lineas) => fs.writeFileSync(path.join(dir, nombre), lineas.join('\n'));
const de = (r, id) => r.hallazgos.filter((h) => h.id === id).map((h) => `${h.linea}:${h.gravedad}`);
const cargarEjemplo = (n) => fs.readdirSync(ej(n)).filter((f) => f.endsWith('.json')).sort()
  .map((f) => validar(JSON.parse(fs.readFileSync(path.join(ej(n), f), 'utf8')), f));

// ---------- análisis estático ----------

test('ejemplo 01: detecta los fallos estáticos sembrados', () => {
  const r = auditar([path.join(ej('01-calculadora-con-fallos'), 'entrada')]);
  assert.deepStrictEqual(ids(r), ['E10', 'E12', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8', 'E9']);
  // `.tabla-fija` es un <div>: que la clase diga «tabla» ya no lo rebaja a info.
  const e9 = r.hallazgos.find((h) => h.id === 'E9');
  assert.deepStrictEqual([e9.archivo, e9.linea, e9.gravedad], ['styles.css', 11, 'aviso']);
});

test('ejemplo 02: página correcta sin hallazgos estáticos', () => {
  assert.deepStrictEqual(auditar([path.join(ej('02-pagina-correcta'), 'entrada')]).hallazgos, []);
});

test('ejemplo 03: tabla ancha y media de escritorio no dan error ni aviso', () => {
  const r = auditar([path.join(ej('03-falsos-positivos'), 'entrada')]);
  assert.ok(r.hallazgos.every((h) => h.gravedad === 'info'), JSON.stringify(r.hallazgos));
});

test('CSS: comentarios, @media min-width, @keyframes; el nombre de clase no cuenta', () => {
  const dir = tmp();
  cssEn(dir, 'a.css', [
    '/* .x { width: 900px } */',
    '@media (min-width: 768px) { .ancho { width: 700px; font-size: 10px } }',
    '@keyframes k { from { width: 800px } }',
    '.ok { width: 500px; max-width: 100%; }',
    '.mal { width: 500px; }',
    '.vat-table { min-width: 420px; }',
  ]);
  const r = auditar([dir]);
  // Sin HTML que lo use, `.vat-table` no se sabe si es una tabla: aviso.
  assert.deepStrictEqual(r.hallazgos.map((h) => `${h.id}:${h.linea}:${h.gravedad}`), ['E9:5:aviso', 'E9:6:aviso']);
});

test('E9 mira el HTML: etiquetas semánticas y contenedores con scroll horizontal', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'p.html'), [
    '<html><head><meta name="viewport" content="width=device-width"><meta name="theme-color" content="#000"></head><body>',
    '<div class="scroll"><table class="t"><tr><td>1</td></tr></table></div>',
    '<div class="caja-tabla">no es una tabla</div>',
    '<pre class="p">código</pre>',
    '<div style="overflow-x: auto"><div class="ancho">fila larga</div></div>',
    '<section class="carrusel"><img src="a.png" width="1" height="1"><div class="tarjeta">1</div></section>',
    '<!-- <div class="comentada"></div> -->',
    '</body></html>',
  ].join('\n'));
  cssEn(dir, 'a.css', [
    '.scroll { overflow-x: auto; }',
    '.t { min-width: 600px; }',
    '.caja-tabla { width: 500px; }',
    '.p { min-width: 500px; }',
    '.ancho { width: 500px; }',
    'table.suelta { min-width: 500px; }',
    '.solo-js { width: 500px; }',
    '.carrusel { overflow: auto hidden; }',
    '.carrusel > .tarjeta { min-width: 400px; }',
  ]);
  const r = auditar([dir]);
  assert.deepStrictEqual(de(r, 'E9'), ['3:aviso', '4:info', '6:info', '7:aviso']);
});

test('árbol HTML: anidación, etiquetas vacías y selectores compuestos', () => {
  const { elementosHtml, cumpleCompuesto } = require('../scripts/auditar-estatico.js');
  const els = elementosHtml('<div id="a" class="x y"><img src="i"><p class="z">t<br>u</p></div><script>"<div class=q>"</script><span class="z"></span>');
  assert.deepStrictEqual(els.map((e) => `${e.tag}:${e.padres.map((p) => p.tag).join('>')}`), ['div:', 'img:div', 'p:div', 'br:div>p', 'span:']);
  const p = els[2];
  assert.strictEqual(cumpleCompuesto(p, '.z'), true);
  assert.strictEqual(cumpleCompuesto(p, 'p.z:hover'), true);
  assert.strictEqual(cumpleCompuesto(p, 'span.z'), false);
  assert.strictEqual(cumpleCompuesto(els[0], 'div#a.x.y'), true);
  assert.strictEqual(cumpleCompuesto(els[0], '#b'), false);
});

test('CSS anidado: selectores combinados, @media anidado y líneas correctas', () => {
  const dir = tmp();
  cssEn(dir, 'a.css', [
    '.tarjeta {',
    '  color: red;',
    '  .titulo { width: 500px; }',
    '  &:hover { font-size: 9px; }',
    '  @media (min-width: 700px) { width: 800px; }',
    '  .pie {',
    '    /* comentario',
    '       de dos líneas */',
    '    min-width: 420px;',
    '  }',
    '}',
  ]);
  const r = auditar([dir]);
  // E5: el `&:hover` anidado también cuenta como :hover fuera de @media (hover: hover).
  assert.deepStrictEqual(r.hallazgos.map((h) => `${h.id}:${h.linea}`), ['E9:3', 'E10:4', 'E5:4', 'E9:9']);
  assert.match(r.hallazgos[0].evidencia, /^\.tarjeta \.titulo \{/);
  assert.match(r.hallazgos[1].evidencia, /^\.tarjeta:hover \{/);
});

test('CSS: punto y coma y llaves dentro de cadenas y url() no rompen el recuento', () => {
  const dir = tmp();
  cssEn(dir, 'a.css', [
    '.u { background: url("data:image/png;base64,AA{}"); content: "a;b"; width: 500px; }',
    '.v { width: 400px; }',
  ]);
  assert.deepStrictEqual(de(auditar([dir]), 'E9'), ['1:aviso', '2:aviso']);
});

test('intervalos: clamp(), min(), max(), rem y vw a 360 px', () => {
  assert.deepStrictEqual(intervalo('500px'), { lo: 500, hi: 500 });
  assert.deepStrictEqual(intervalo('clamp(300px, 100vw, 600px)'), { lo: 360, hi: 360 });
  assert.deepStrictEqual(intervalo('2rem'), { lo: 32, hi: 32 });
  assert.strictEqual(intervalo('min(500px, 100%)').hi, 500);
  assert.strictEqual(intervalo('min(500px, 100%)').lo, -Infinity);
  assert.strictEqual(intervalo('max(400px, 50%)').lo, 400);
  assert.strictEqual(intervalo('calc(100% - 2px)').lo, -Infinity);
  assert.deepStrictEqual(intervalo('clamp(9px, 2vw, 10px)'), { lo: 9, hi: 9 });
});

test('E9 y E10 con funciones: solo avisan cuando el resultado es seguro', () => {
  const dir = tmp();
  cssEn(dir, 'a.css', [
    '.a { width: clamp(300px, 100vw, 600px); }',
    '.b { width: max(400px, 50%); }',
    '.c { width: min(500px, 100%); }',
    '.d { font-size: clamp(9px, 2vw, 10px); }',
    '.e { font-size: clamp(10px, 4vw, 16px); }',
  ]);
  const r = auditar([dir]);
  assert.deepStrictEqual(r.hallazgos.map((h) => `${h.id}:${h.linea}`), ['E9:2', 'E10:4']);
});

test('atajos: font y inset', () => {
  assert.strictEqual(tamanoDeFont('italic 600 clamp(10px,3vw,14px)/1.4 "Inter", sans-serif'), 'clamp(10px,3vw,14px)');
  assert.strictEqual(tamanoDeFont('bold 10px/1.2 Arial'), '10px');
  assert.strictEqual(tamanoDeFont('caption'), null);
  assert.strictEqual(bottomDeInset('auto 0 0 0'), '0');
  assert.strictEqual(bottomDeInset('0'), '0');
  assert.strictEqual(bottomDeInset('0 0 auto'), 'auto');

  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'p.html'), '<html><head><meta name="viewport" content="width=device-width, viewport-fit=cover"><meta name="theme-color" content="#000"></head><body></body></html>');
  cssEn(dir, 'a.css', [
    '.barra { position: fixed; inset: auto 0 0 0; }',
    '.techo { position: fixed; inset: 0 0 auto 0; }',
    '.letra { font: 600 10px/1.2 Arial; }',
  ]);
  const r = auditar([dir]);
  assert.deepStrictEqual(r.hallazgos.map((h) => `${h.archivo}:${h.id}:${h.linea}`).sort(), ['a.css:E10:3', 'a.css:E7:1', 'p.html:E6:1']);
});

test('viewport: user-scalable=no es error y maximum-scale=3 es aviso', () => {
  const dir = tmp();
  const pagina = (c) => `<html><head><meta name="viewport" content="${c}"><meta name="theme-color" content="#000"></head><body></body></html>`;
  fs.writeFileSync(path.join(dir, 'a.html'), pagina('width=device-width, user-scalable=no'));
  fs.writeFileSync(path.join(dir, 'b.html'), pagina('width=device-width, maximum-scale=3'));
  assert.deepStrictEqual(auditar([dir]).hallazgos.map((h) => `${h.archivo}:${h.id}:${h.gravedad}`), ['a.html:E2:error', 'b.html:E2:aviso']);
});

// ---------- informe ----------

const nav = (ancho, alto, hallazgos, extra = {}) => {
  const d = { herramienta: 'auditoria-movil', tipo: 'navegador', version: '1.1.0', viewport: { ancho, alto, dpr: 1, orientacion: ancho > alto ? 'apaisado' : 'vertical' }, hallazgos, ...extra };
  d.control = calcularHuella(d);
  return d;
};
const hz = (id, gravedad, selector = 'button.a') => ({ id, gravedad, selector, mensaje: '' });

test('penalización: la primera aparición pesa más y hay tope por regla', () => {
  assert.deepStrictEqual([1, 2, 3, 4, 10].map((n) => penalizacion('error', n)), [8, 12, 16, 20, 20]);
  assert.deepStrictEqual([1, 2, 6, 7].map((n) => penalizacion('aviso', n)), [3, 4, 8, 8]);
  assert.strictEqual(penalizacion('info', 5), 0);
});

test('nota y veredicto: topes, bloqueantes y R11', () => {
  const est = { herramienta: 'auditoria-movil', tipo: 'estatico', hallazgos: [1, 2, 3, 4, 5].map((n) => ({ id: 'E9', gravedad: 'aviso', archivo: 'x.css', linea: n, mensaje: '' })) };
  let p = puntuar(combinar([est]).lista);
  assert.deepStrictEqual([p.nota, p.veredicto], [93, 'Apta']);
  p = puntuar(combinar([nav(375, 812, [hz('R3', 'error', 'input')])]).lista);
  assert.deepStrictEqual([p.nota, p.veredicto], [92, 'No apta']);
  p = puntuar(combinar([nav(375, 812, [hz('R11', 'error', 'div.mapa')])]).lista);
  assert.strictEqual(p.veredicto, 'No apta');
  p = puntuar(combinar([nav(375, 812, [hz('R2a', 'error')])]).lista);
  assert.deepStrictEqual([p.nota, p.veredicto], [92, 'Mejorable']);
});

test('informe: el mismo fallo en dos anchos cuenta una vez; X1 detecta canvas de resolución fija', () => {
  const conCanvas = (ancho, pantalla) => nav(ancho, 800, [hz('R2b', 'aviso')], { canvas: [{ selector: 'canvas#g', internoPx: 900, pantallaPx: pantalla }] });
  const { lista } = combinar([conCanvas(375, 343), conCanvas(390, 358)]);
  assert.deepStrictEqual(lista.map((h) => h.id), ['R2b', 'X1']);
  assert.deepStrictEqual(lista[0].en, ['375 px', '390 px']);
});

test('informe: un fallo que es error en un ancho y aviso en otro no se eleva a error en todos', () => {
  const c = combinar([
    nav(360, 780, [hz('R11', 'aviso', 'div.mapa')]),
    nav(390, 844, [hz('R11', 'aviso', 'div.mapa')]),
    nav(829, 390, [hz('R11', 'error', 'div.mapa')]),
  ]);
  assert.deepStrictEqual(c.lista.map((h) => `${h.id}:${h.gravedad}:${h.en.join(',')}`), ['R11:error:829 px apaisado', 'R11:aviso:360 px,390 px']);
  const p = puntuar(c.lista, c.faltan);
  assert.deepStrictEqual([p.nota, p.errores, p.avisos, p.veredicto], [89, 1, 1, 'No apta']);
  // Solo avisos (no atrapa el scroll en ningún ancho): no bloquea el veredicto.
  const soloAviso = combinar([nav(360, 780, [hz('R11', 'aviso', 'div.mapa')])]);
  assert.strictEqual(puntuar(soloAviso.lista).veredicto, 'Apta');
});

test('informe: apaisado etiquetado y anchos obligatorios que faltan', () => {
  let c = combinar([nav(360, 780, []), nav(829, 390, [hz('R6', 'error', null)])]);
  assert.deepStrictEqual(c.vistas.map((v) => v.etiqueta), ['360 px', '829 px apaisado']);
  assert.deepStrictEqual(c.faltan, ['390 px', '600 px']);
  assert.deepStrictEqual(c.lista[0].en, ['829 px apaisado']);
  assert.strictEqual(puntuar(c.lista, c.faltan).provisional, true);
  c = combinar([nav(360, 780, []), nav(390, 844, []), nav(600, 900, []), nav(844, 390, [])]);
  assert.deepStrictEqual(c.faltan, []);
  // Solo análisis de código: no se exigen anchos.
  assert.deepStrictEqual(combinar([{ herramienta: 'auditoria-movil', tipo: 'estatico', hallazgos: [] }]).faltan, []);
});

test('informe: el orden de los archivos de entrada no cambia el resultado', () => {
  const res = cargarEjemplo('04-tablet-y-apaisado');
  const texto = (lista) => { const c = combinar(lista); return markdown(lista, c, puntuar(c.lista, c.faltan)); };
  const base = texto(res);
  for (const orden of [[...res].reverse(), [res[2], res[0], res[4], res[1], res[3]]]) assert.strictEqual(texto(orden), base);
});

test('informe: rechaza un JSON del navegador con la huella alterada', () => {
  const d = nav(375, 812, [hz('R3', 'error', 'input')]);
  assert.doesNotThrow(() => validar(d, 'ok.json'));
  const copia = JSON.parse(JSON.stringify(d));
  copia.hallazgos[0].gravedad = 'aviso';
  assert.throws(() => validar(copia, 'mal.json'), /huella no coincide/);
  const sinHuella = { ...d };
  delete sinHuella.control;
  assert.throws(() => validar(sinHuella, 'sin.json'), /huella no coincide/);
});

test('ejemplos: transición a 600 px y apaisado en el ejemplo 04', () => {
  const c = combinar(cargarEjemplo('04-tablet-y-apaisado'));
  const en = (id) => c.lista.filter((h) => h.id === id).map((h) => h.en.join(','));
  assert.deepStrictEqual(en('R5c'), ['600 px']);
  assert.deepStrictEqual(en('R6'), ['829 px apaisado']);
  assert.deepStrictEqual(en('R12'), ['829 px apaisado']);
  assert.strictEqual(c.lista.filter((h) => h.id === 'R2a').length, 1);
  // El mapa atrapa el scroll solo en apaisado; en vertical deja sitio para deslizar.
  assert.deepStrictEqual(c.lista.filter((h) => h.id === 'R11').map((h) => `${h.gravedad}:${h.en.join(',')}`),
    ['error:829 px apaisado', 'aviso:360 px,390 px,600 px']);
});

test('ejemplos: las salidas esperadas coinciden con lo que genera informe.js', () => {
  for (const n of EJEMPLOS) {
    const res = cargarEjemplo(n);
    const c = combinar(res);
    assert.strictEqual(markdown(res, c, puntuar(c.lista, c.faltan)), fs.readFileSync(path.join(ej(n), 'salida-esperada.md'), 'utf8'), n);
  }
});
