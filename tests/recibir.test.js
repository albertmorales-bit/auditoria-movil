// Tests del receptor local: token, origen, nombres de archivo, tamaño y validación del contenido.
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { crearReceptor } = require('../scripts/recibir.js');
const { calcularHuella } = require('../scripts/huella.js');

const TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const ORIGEN = 'http://localhost:8342';

function pedir(puerto, { metodo = 'GET', ruta, cuerpo, origen }) {
  return new Promise((resolver, rechazar) => {
    const cabeceras = {};
    if (origen) cabeceras.Origin = origen;
    if (cuerpo !== undefined) cabeceras['Content-Type'] = 'text/plain;charset=UTF-8';
    const req = http.request({ host: '127.0.0.1', port: puerto, path: ruta, method: metodo, headers: cabeceras }, (res) => {
      let texto = '';
      res.on('data', (c) => (texto += c));
      res.on('end', () => resolver({ estado: res.statusCode, texto, cabeceras: res.headers }));
    });
    req.on('error', (e) => (e.code === 'ECONNRESET' || e.code === 'EPIPE' ? resolver({ estado: 'cortada' }) : rechazar(e)));
    if (cuerpo !== undefined) req.write(cuerpo);
    req.end();
  });
}

const valido = () => {
  const d = { herramienta: 'auditoria-movil', tipo: 'navegador', version: '1.1.0', viewport: { ancho: 375, alto: 812 }, resumen: { error: 0, aviso: 0, info: 0 }, hallazgos: [] };
  d.control = calcularHuella(d);
  return d;
};

test('receptor: token, origen, nombres, tamaño y contenido', async (t) => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'am-rec-'));
  const servidor = crearReceptor({ carpeta, token: TOKEN, origenes: [ORIGEN], maxBytes: 4096 });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const puerto = servidor.address().port;
  t.after(() => servidor.close());
  const q = `?t=${TOKEN}`;

  await t.test('sin token o con token incorrecto: 403', async () => {
    assert.strictEqual((await pedir(puerto, { ruta: '/auditoria-navegador.js' })).estado, 403);
    assert.strictEqual((await pedir(puerto, { ruta: '/auditoria-navegador.js?t=otro' })).estado, 403);
    assert.strictEqual((await pedir(puerto, { metodo: 'POST', ruta: '/movil-375.json', cuerpo: JSON.stringify(valido()) })).estado, 403);
  });

  await t.test('con token sirve el script de medición', async () => {
    const r = await pedir(puerto, { ruta: `/auditoria-navegador.js${q}`, origen: ORIGEN });
    assert.strictEqual(r.estado, 200);
    assert.match(r.texto, /^\(opciones = \{\}\) =>/);
    assert.strictEqual(r.cabeceras['access-control-allow-origin'], ORIGEN);
  });

  await t.test('origen no permitido: 403 aunque el token sea correcto', async () => {
    const r = await pedir(puerto, { metodo: 'POST', ruta: `/movil-375.json${q}`, cuerpo: JSON.stringify(valido()), origen: 'https://malicioso.example' });
    assert.strictEqual(r.estado, 403);
    assert.strictEqual(r.cabeceras['access-control-allow-origin'], undefined);
  });

  await t.test('preflight OPTIONS de un origen permitido', async () => {
    const r = await pedir(puerto, { metodo: 'OPTIONS', ruta: `/movil-375.json${q}`, origen: ORIGEN });
    assert.strictEqual(r.estado, 204);
    assert.strictEqual(r.cabeceras['access-control-allow-private-network'], 'true');
  });

  await t.test('nombres fuera de ^[a-z0-9_-]+\\.json$: 400', async () => {
    for (const nombre of ['Movil.json', 'movil.375.json', 'movil%20375.json', 'movil.txt', '.json', 'sub%2Fmovil.json']) {
      const r = await pedir(puerto, { metodo: 'POST', ruta: `/${nombre}${q}`, cuerpo: JSON.stringify(valido()), origen: ORIGEN });
      assert.strictEqual(r.estado, 400, nombre);
    }
  });

  await t.test('demasiado grande: 413 y no guarda nada', async () => {
    const grande = JSON.stringify({ ...valido(), relleno: 'x'.repeat(5000) });
    const r = await pedir(puerto, { metodo: 'POST', ruta: `/grande${q}`.replace('grande', 'grande.json'), cuerpo: grande, origen: ORIGEN });
    assert.ok(r.estado === 413 || r.estado === 'cortada', String(r.estado));
    assert.strictEqual(fs.existsSync(path.join(carpeta, 'grande.json')), false);
  });

  await t.test('contenido no válido: 400', async () => {
    const otro = { herramienta: 'otra', hallazgos: [] };
    const alterado = { ...valido(), url: 'cambiada' };
    for (const cuerpo of ['no es json', JSON.stringify(otro), JSON.stringify(alterado)]) {
      const r = await pedir(puerto, { metodo: 'POST', ruta: `/malo${q}`.replace('malo', 'malo.json'), cuerpo, origen: ORIGEN });
      assert.strictEqual(r.estado, 400, cuerpo.slice(0, 30));
    }
    assert.strictEqual(fs.existsSync(path.join(carpeta, 'malo.json')), false);
  });

  await t.test('petición correcta: 200 y archivo idéntico al enviado', async () => {
    const d = valido();
    const r = await pedir(puerto, { metodo: 'POST', ruta: `/movil-375_vertical.json${q}`, cuerpo: JSON.stringify(d), origen: ORIGEN });
    assert.strictEqual(r.estado, 200);
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(carpeta, 'movil-375_vertical.json'), 'utf8')), d);
    assert.deepStrictEqual(fs.readdirSync(carpeta), ['movil-375_vertical.json']);
  });
});

test('receptor: sin lista de orígenes acepta cualquiera que traiga el token', async (t) => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'am-rec-'));
  const servidor = crearReceptor({ carpeta, token: TOKEN });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  t.after(() => servidor.close());
  const r = await pedir(servidor.address().port, { metodo: 'POST', ruta: `/a.json?t=${TOKEN}`, cuerpo: JSON.stringify(valido()), origen: 'https://kalculia.com' });
  assert.strictEqual(r.estado, 200);
  assert.strictEqual(r.cabeceras['access-control-allow-origin'], 'https://kalculia.com');
});

test('receptor: no arranca sin token', () => {
  assert.throws(() => crearReceptor({ carpeta: os.tmpdir() }), /token/);
});
