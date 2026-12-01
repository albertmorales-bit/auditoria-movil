#!/usr/bin/env node
// Receptor local: guarda en disco los JSON que envía auditoria-navegador.js, para no copiarlos a mano.
// Uso: node recibir.js <carpeta-salida> [--puerto 8399] [--origen https://ejemplo.com ...] [--token <hex>]
// Sirve el script de medición en GET /auditoria-navegador.js?t=<token> y guarda POST /<nombre>.json?t=<token>.
// Seguridad: solo 127.0.0.1; token aleatorio por ejecución (obligatorio en cada petición);
// si se dan --origen, solo acepta esos orígenes; nombres ^[a-z0-9_-]+\.json$; máximo 2 MB; JSON de auditoria-movil.
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { comprobarHuella } = require('./huella.js');

const MAX_BYTES = 2 * 1024 * 1024;
const NOMBRE_VALIDO = /^[a-z0-9_-]{1,100}\.json$/;

function tokensIguales(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function crearReceptor({ carpeta, token, origenes = [], maxBytes = MAX_BYTES, log = () => {} }) {
  if (!carpeta || !token) throw new Error('crearReceptor necesita carpeta y token');
  const permitidos = new Set(origenes.map((o) => String(o).replace(/\/+$/, '')));

  return http.createServer((req, res) => {
    const origen = req.headers.origin;
    const cab = {
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Private-Network': 'true',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    };
    const responder = (codigo, texto, extra = {}) => {
      res.writeHead(codigo, { ...cab, 'Content-Type': 'text/plain; charset=utf-8', ...extra });
      res.end(texto);
    };

    // 1) Origen: si hay lista, solo esos. Sin cabecera Origin (Node, curl) se exige igualmente el token.
    if (origen) {
      if (permitidos.size && !permitidos.has(origen)) return responder(403, 'Origen no permitido');
      cab['Access-Control-Allow-Origin'] = origen;
    }
    if (req.method === 'OPTIONS') { res.writeHead(204, cab); return res.end(); }

    // 2) Token de esta ejecución.
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (!tokensIguales(url.searchParams.get('t'), token)) return responder(403, 'Token no válido');

    const nombre = url.pathname.replace(/^\/+/, '');
    if (req.method === 'GET' && nombre === 'auditoria-navegador.js') {
      res.writeHead(200, { ...cab, 'Content-Type': 'text/javascript; charset=utf-8' });
      return res.end(fs.readFileSync(path.join(__dirname, 'auditoria-navegador.js'), 'utf8'));
    }
    if (req.method !== 'POST') return responder(405, 'Usa POST /nombre.json?t=<token>');
    if (!NOMBRE_VALIDO.test(nombre)) return responder(400, 'Nombre no válido: solo a-z, 0-9, _ y - con .json');

    // 3) Tamaño: por cabecera y contando bytes reales.
    const declarado = Number(req.headers['content-length']);
    if (Number.isFinite(declarado) && declarado > maxBytes) {
      responder(413, 'Demasiado grande', { Connection: 'close' });
      return req.resume();
    }
    const trozos = [];
    let bytes = 0;
    let cortado = false;
    req.on('data', (c) => {
      if (cortado) return;
      bytes += c.length;
      if (bytes > maxBytes) {
        cortado = true;
        responder(413, 'Demasiado grande', { Connection: 'close' });
        req.resume();
        return;
      }
      trozos.push(c);
    });
    req.on('end', () => {
      if (cortado) return;
      let datos;
      try { datos = JSON.parse(Buffer.concat(trozos).toString('utf8')); } catch { return responder(400, 'JSON no válido'); }
      if (!datos || datos.herramienta !== 'auditoria-movil' || !Array.isArray(datos.hallazgos)) {
        return responder(400, 'No es un resultado de auditoria-movil');
      }
      if (datos.control !== undefined && !comprobarHuella(datos)) return responder(400, 'La huella no coincide: datos alterados');
      const destino = path.join(carpeta, nombre);
      fs.writeFileSync(destino, JSON.stringify(datos, null, 2) + '\n', 'utf8');
      log(`Guardado ${destino} (${datos.resumen?.error ?? '?'} errores, ${datos.resumen?.aviso ?? '?'} avisos)`);
      responder(200, 'ok');
    });
  });
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const valores = (flag) => args.flatMap((a, i) => (a === flag && args[i + 1] ? [args[i + 1]] : []));
  const usados = new Set(args.flatMap((a, i) => (a.startsWith('--') ? [i, i + 1] : [])));
  const carpeta = args.find((a, i) => !usados.has(i));
  const puerto = Number(valores('--puerto')[0] ?? 8399);
  const token = valores('--token')[0] || crypto.randomBytes(16).toString('hex');
  const origenes = valores('--origen');
  if (!carpeta || !Number.isInteger(puerto) || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) {
    console.error('Uso: node recibir.js <carpeta-salida> [--puerto 8399] [--origen https://ejemplo.com ...] [--token <16-128 caracteres>]');
    process.exit(2);
  }
  fs.mkdirSync(carpeta, { recursive: true });
  crearReceptor({ carpeta, token, origenes, log: console.log }).listen(puerto, '127.0.0.1', () => {
    console.log(`Recibiendo en http://localhost:${puerto}/ → ${path.resolve(carpeta)}`);
    console.log(`Token: ${token}`);
    console.log(origenes.length ? `Orígenes permitidos: ${origenes.join(', ')}` : 'Orígenes: cualquiera con token (usa --origen para restringir)');
  });
}

module.exports = { crearReceptor, NOMBRE_VALIDO, MAX_BYTES };
