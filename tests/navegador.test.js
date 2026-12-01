// Tests de las funciones puras de auditoria-navegador.js (geometría, clasificación, huella).
// El archivo es una sola función flecha; con { exponer: true } devuelve sus funciones sin tocar el DOM.
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const huella = require('../scripts/huella.js');

const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'auditoria-navegador.js'), 'utf8');
const f = (0, eval)('(' + src + ')')({ exponer: true });
const caja = (x, y, w, h) => ({ x, y, w, h, r: x + w, b: y + h });

test('círculo de 24 px frente a un rectángulo (WCAG 2.5.8)', () => {
  // Objetivo de 20×20 en (0,0): centro (10,10). Otro objetivo empieza a la derecha.
  assert.strictEqual(f.circuloCortaRect(10, 10, caja(21, 0, 100, 48)), true);   // 11 px del centro: corta
  assert.strictEqual(f.circuloCortaRect(10, 10, caja(22, 0, 100, 48)), false);  // 12 px exactos: solo toca
  assert.strictEqual(f.circuloCortaRect(10, 10, caja(23, 0, 100, 48)), false);  // 13 px: libre
  // En diagonal: esquina a √(8²+8²) ≈ 11,3 px → corta; a √(9²+9²) ≈ 12,7 px → no.
  assert.strictEqual(f.circuloCortaRect(10, 10, caja(18, 18, 20, 20)), true);
  assert.strictEqual(f.circuloCortaRect(10, 10, caja(19, 19, 20, 20)), false);
});

test('círculos de 24 px entre dos objetivos pequeños', () => {
  assert.strictEqual(f.circulosSeCortan({ cx: 0, cy: 0 }, { cx: 23, cy: 0 }), true);
  assert.strictEqual(f.circulosSeCortan({ cx: 0, cy: 0 }, { cx: 24, cy: 0 }), false);
  assert.strictEqual(f.circulosSeCortan({ cx: 0, cy: 0 }, { cx: 16, cy: 16 }), true);  // 22,6 px
  assert.strictEqual(f.circulosSeCortan({ cx: 0, cy: 0 }, { cx: 17, cy: 17 }), false); // 24,04 px
});

test('microetiquetas frente a texto corrido', () => {
  for (const t of ['29N', 'NUEVO', 'Ver más', ' IVA ', 'Paso 1']) assert.strictEqual(f.esMicroetiqueta(t), true, t);
  for (const t of ['', 'Última revisión', 'tres palabras aquí', 'Resultado orientativo del cálculo']) assert.strictEqual(f.esMicroetiqueta(t), false, t);
});

test('touch-action: qué valores dejan desplazar en vertical (MDN)', () => {
  for (const v of ['auto', 'manipulation', 'pan-y', 'pan-x pan-y', 'pan-y pinch-zoom', undefined]) assert.strictEqual(f.permitePanY(v), true, String(v));
  for (const v of ['none', 'pan-x', 'pinch-zoom', 'pan-left pan-right']) assert.strictEqual(f.permitePanY(v), false, v);
});

test('R11: trampa de scroll (error) frente a zona grande con sitio para deslizar (aviso)', () => {
  // Apaisado 829×390: mapa de 797×360 deja < 48 px libres en ambos ejes al llenar la pantalla → trampa.
  assert.strictEqual(f.clasificarBloqueo(797, 360, 829, 390, false), 'error');
  // Vertical 360×780: el mismo mapa (328×360) deja más de 48 px arriba o abajo → aviso.
  assert.strictEqual(f.clasificarBloqueo(328, 360, 360, 780, false), 'aviso');
  // Ancho de pantalla completo pero con franja lateral de 48 px exactos: no es trampa.
  assert.strictEqual(f.clasificarBloqueo(781, 900, 829, 390, false), 'aviso');
  // html/body siempre es trampa; una zona pequeña no cuenta.
  assert.strictEqual(f.clasificarBloqueo(10, 10, 360, 780, true), 'error');
  assert.strictEqual(f.clasificarBloqueo(150, 300, 360, 780, false), null);
  assert.strictEqual(f.clasificarBloqueo(300, 150, 360, 780, false), null);
});

test('separación entre controles: misma columna, misma fila, diagonal y solape', () => {
  assert.deepStrictEqual(f.separacion(caja(0, 0, 100, 40), caja(0, 44, 100, 40)), { eje: 'vertical', hueco: 4, ladoA: 40, ladoB: 40 });
  assert.deepStrictEqual(f.separacion(caja(0, 0, 100, 48), caja(101, 0, 20, 20)), { eje: 'horizontal', hueco: 1, ladoA: 100, ladoB: 20 });
  assert.strictEqual(f.separacion(caja(0, 0, 10, 10), caja(20, 20, 10, 10)), null);
  assert.strictEqual(f.separacion(caja(0, 0, 10, 10), caja(5, 5, 10, 10)), null);
});

test('la huella del navegador y la de Node son la misma función', () => {
  for (const t of ['', 'abc', '{"a":1,"b":"ñ€😀"}', 'x'.repeat(5000)]) assert.strictEqual(f.fnv1a(t), huella.fnv1a(t));
});

test('los JSON de los ejemplos traen una huella válida', () => {
  const dir = path.join(__dirname, '..', 'examples');
  let n = 0;
  for (const ejemplo of fs.readdirSync(dir)) {
    for (const archivo of fs.readdirSync(path.join(dir, ejemplo)).filter((a) => a.startsWith('navegador-'))) {
      const datos = JSON.parse(fs.readFileSync(path.join(dir, ejemplo, archivo), 'utf8'));
      assert.strictEqual(huella.comprobarHuella(datos), true, `${ejemplo}/${archivo}`);
      n++;
    }
  }
  assert.strictEqual(n, 16);
});
