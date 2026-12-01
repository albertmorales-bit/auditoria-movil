#!/usr/bin/env node
// Junta los JSON de auditar-estatico.js y auditoria-navegador.js en un informe Markdown con nota.
// Uso: node informe.js <resultado.json> [...] [--salida informe.md] [--json]
// La nota y el veredicto se calculan aquí (references/criterios.md, «Puntuación»), nunca a ojo.
// Determinista: el orden de los archivos de entrada no cambia el resultado.
'use strict';

const fs = require('fs');
const path = require('path');
const { comprobarHuella } = require('./huella.js');

// Penalización por regla y gravedad: la primera aparición pesa más que las siguientes, con tope.
const PENALIZACION = {
  error: { base: 8, extra: 4, tope: 20 },
  aviso: { base: 3, extra: 1, tope: 8 },
  info: { base: 0, extra: 0, tope: 0 },
};
const BLOQUEANTES = new Set(['R1', 'R3', 'R9', 'R11', 'E1']);
const ORDEN = { error: 0, aviso: 1, info: 2 };
// Anchos que tiene que cubrir una auditoría completa (references/metodo.md). Tolerancia de 20 px por barras de scroll.
const OBLIGATORIOS = [
  { ancho: 360, orientacion: 'vertical' },
  { ancho: 390, orientacion: 'vertical' },
  { ancho: 600, orientacion: 'vertical' },
  { ancho: 844, orientacion: 'apaisado' },
];
const TOLERANCIA_PX = 20;

const orientacionDe = (vp) => vp?.orientacion || (vp?.ancho > vp?.alto ? 'apaisado' : 'vertical');
const etiquetaAncho = (vp) => `${vp?.ancho ?? '?'} px${orientacionDe(vp) === 'apaisado' ? ' apaisado' : ''}`;

function validar(datos, nombre) {
  if (!datos || datos.herramienta !== 'auditoria-movil' || !Array.isArray(datos.hallazgos)) {
    throw new Error(`${nombre}: no es un resultado de auditoria-movil`);
  }
  if (datos.tipo === 'navegador') {
    const conHuella = datos.control !== undefined || String(datos.version || '') >= '1.1';
    if (conHuella && !comprobarHuella(datos)) {
      throw new Error(`${nombre}: la huella no coincide; el JSON se ha modificado o se copió mal. Vuelve a medir y guárdalo sin tocarlo.`);
    }
  }
  return datos;
}

function cargar(archivo) {
  let datos;
  try {
    datos = JSON.parse(fs.readFileSync(archivo, 'utf8').replace(/^﻿/, ''));
  } catch (e) {
    throw new Error(`${archivo}: no es un JSON válido (${e.message})`);
  }
  return validar(datos, archivo);
}

// Orden canónico de las entradas: primero el código, luego cada medición por ancho, alto y URL.
function ordenar(resultados) {
  const clave = (r) => [r.tipo === 'estatico' ? 0 : 1, r.viewport?.ancho ?? 0, r.viewport?.alto ?? 0, r.url || '', r.control || ''];
  return [...resultados].sort((a, b) => {
    const x = clave(a), y = clave(b);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
    return 0;
  });
}

function combinar(entrada) {
  const resultados = ordenar(entrada);
  const mapa = new Map(); // clave → hallazgo agrupado
  const vistas = [];
  for (const r of resultados) {
    const donde = r.tipo === 'navegador' ? etiquetaAncho(r.viewport) : 'código';
    if (r.tipo === 'navegador' && !vistas.some((v) => v.etiqueta === donde)) vistas.push({ etiqueta: donde, ancho: r.viewport?.ancho, orientacion: orientacionDe(r.viewport) });
    for (const h of r.hallazgos) {
      if (!h || !PENALIZACION.hasOwnProperty(h.gravedad)) continue;
      const lugar = h.archivo ? `${h.archivo}:${h.linea}` : (h.selector || '(página)');
      // La gravedad forma parte de la clave: un fallo que es error en apaisado y aviso en vertical
      // sale dos veces, cada una con sus anchos, y nunca se eleva a error en todos.
      const clave = `${h.id}|${lugar}|${h.gravedad}`;
      const previo = mapa.get(clave);
      if (previo) {
        if (!previo.en.includes(donde)) previo.en.push(donde);
      } else {
        mapa.set(clave, { ...h, lugar, en: [donde] });
      }
    }
  }

  // X1: canvas con la misma resolución interna en anchos distintos.
  const porCanvas = new Map();
  for (const r of resultados.filter((x) => x.tipo === 'navegador')) {
    for (const c of r.canvas || []) {
      if (!porCanvas.has(c.selector)) porCanvas.set(c.selector, []);
      porCanvas.get(c.selector).push({ etiqueta: etiquetaAncho(r.viewport), ...c });
    }
  }
  for (const [selector, medidas] of porCanvas) {
    const pantallas = [...new Set(medidas.map((m) => Math.round(m.pantallaPx)))];
    const internos = new Set(medidas.map((m) => m.internoPx));
    if (pantallas.length > 1 && internos.size === 1) {
      mapa.set(`X1|${selector}`, {
        id: 'X1', gravedad: 'aviso', lugar: selector, selector,
        mensaje: `El canvas dibuja siempre a ${[...internos][0]} px aunque en pantalla mida ${pantallas.join(' / ')} px: resolución fija que se escala (letra diminuta en móvil).`,
        en: [...new Set(medidas.map((m) => m.etiqueta))],
      });
    }
  }

  // R9 repite E1/E2 cuando el análisis de código ya encontró el mismo problema del viewport.
  const valores = [...mapa.values()];
  const hayE12 = valores.some((h) => h.id === 'E1' || h.id === 'E2');
  // R5d («alguna opción no cabe») sobra si ese mismo desplegable ya tiene R5c («la elegida no cabe»).
  const conR5c = new Set(valores.filter((h) => h.id === 'R5c').map((h) => h.lugar));
  const lista = valores
    .filter((h) => !(hayE12 && h.id === 'R9') && !(h.id === 'R5d' && conR5c.has(h.lugar)))
    .sort((a, b) => ORDEN[a.gravedad] - ORDEN[b.gravedad] || a.id.localeCompare(b.id, 'es', { numeric: true }) || a.lugar.localeCompare(b.lugar, 'es'));

  // Cobertura: anchos obligatorios medidos o no.
  const faltan = OBLIGATORIOS.filter((o) => !vistas.some((v) => v.orientacion === o.orientacion && Math.abs(v.ancho - o.ancho) <= TOLERANCIA_PX))
    .map((o) => `${o.ancho} px${o.orientacion === 'apaisado' ? ' apaisado' : ''}`);
  const hayNavegador = vistas.length > 0;
  return { lista, vistas, faltan: hayNavegador ? faltan : [], hayNavegador };
}

function penalizacion(gravedad, n) {
  const p = PENALIZACION[gravedad];
  return n > 0 ? Math.min(p.tope, p.base + p.extra * (n - 1)) : 0;
}

function puntuar(lista, faltan = []) {
  const cuenta = {};
  for (const h of lista) {
    const k = `${h.id}|${h.gravedad}`;
    cuenta[k] = (cuenta[k] || 0) + 1;
  }
  const total = Object.entries(cuenta).reduce((s, [k, n]) => s + penalizacion(k.split('|')[1], n), 0);
  const nota = Math.max(0, 100 - total);
  const errores = lista.filter((h) => h.gravedad === 'error');
  const bloqueante = errores.some((h) => BLOQUEANTES.has(h.id));
  let veredicto;
  if (nota < 60 || bloqueante) veredicto = 'No apta';
  else if (nota >= 85 && errores.length === 0) veredicto = 'Apta';
  else veredicto = 'Mejorable';
  return {
    nota, veredicto, provisional: faltan.length > 0,
    errores: errores.length, avisos: lista.filter((h) => h.gravedad === 'aviso').length, info: lista.filter((h) => h.gravedad === 'info').length,
  };
}

function markdown(entrada, { lista, vistas, faltan, hayNavegador }, p) {
  const resultados = ordenar(entrada);
  const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const urls = [...new Set(resultados.filter((r) => r.url).map((r) => r.url))];
  const estatico = resultados.find((r) => r.tipo === 'estatico');
  const recortes = resultados.filter((r) => r.recortados && Object.keys(r.recortados).length);
  const l = [];
  l.push('# Auditoría móvil', '');
  if (urls.length) l.push(`**Página:** ${urls.join(', ')}  `);
  if (estatico) l.push(`**Código revisado:** ${estatico.archivos} ${estatico.archivos === 1 ? 'archivo' : 'archivos'}  `);
  l.push(`**Anchos medidos:** ${vistas.length ? vistas.map((v) => v.etiqueta).join(', ') : 'ninguno (solo análisis de código)'}`, '');
  l.push(`## Resultado: ${p.veredicto}${p.provisional ? ' (provisional)' : ''} — ${p.nota}/100`, '');
  l.push(`${p.errores} errores · ${p.avisos} avisos · ${p.info} para revisar a mano`, '');
  if (faltan.length) l.push(`Faltan anchos obligatorios: ${faltan.join(', ')}. El veredicto puede cambiar al medirlos.`, '');
  if (!lista.length) l.push('No se ha encontrado ningún fallo con las comprobaciones automáticas.', '');
  const grupos = [['error', 'Errores (rompen o impiden usar la página en el móvil)'], ['aviso', 'Avisos (molestan o se ven mal)'], ['info', 'Para revisar a mano']];
  for (const [g, titulo] of grupos) {
    const items = lista.filter((h) => h.gravedad === g);
    if (!items.length) continue;
    l.push(`## ${titulo}`, '', '| Id | Dónde | Qué pasa | En |', '|---|---|---|---|');
    for (const h of items) {
      const donde = h.archivo ? `\`${h.lugar}\`` : `\`${esc(h.lugar)}\`${h.texto ? ` («${esc(h.texto)}»)` : ''}`;
      l.push(`| ${h.id} | ${donde} | ${esc(h.mensaje)} | ${h.en.join(', ')} |`);
    }
    l.push('');
  }
  if (recortes.length) {
    l.push('## Fallos no listados (superan el máximo de ejemplos)', '');
    for (const r of recortes) {
      l.push(`- ${etiquetaAncho(r.viewport)}: ${Object.entries(r.recortados).map(([k, n]) => `${k} = ${n} en total`).join(', ')}`);
    }
    l.push('');
  }
  l.push('## Lo que esta auditoría no comprueba', '');
  l.push('- El teclado del móvil, el zoom real al tocar campos y la barra del navegador que se esconde (solo se detecta la causa).');
  l.push('- La densidad de píxeles de un móvil real si el navegador de la prueba era de escritorio (afecta a R7 y R8).');
  l.push('- Velocidad en red móvil, contraste de color y lectores de pantalla.');
  if (!hayNavegador) l.push('- Nada medido en el navegador: faltan R1–R13 (scroll lateral, objetivos táctiles, letra de campos…).');
  l.push('', '_Nota calculada con scripts/informe.js: por cada regla, un error resta 8 y cada error más 4 (tope 20); un aviso resta 3 y cada aviso más 1 (tope 8)._', '');
  return l.join('\n');
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const iSal = args.indexOf('--salida');
  const salida = iSal >= 0 ? args[iSal + 1] : null;
  const comoJson = args.includes('--json');
  const archivos = args.filter((a, i) => a !== '--json' && (iSal < 0 || (i !== iSal && i !== iSal + 1)));
  if (!archivos.length) {
    console.error('Uso: node informe.js <resultado.json> [...] [--salida informe.md] [--json]');
    process.exit(2);
  }
  let resultados;
  try {
    resultados = archivos.map((a) => cargar(path.resolve(a)));
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
  const combinado = combinar(resultados);
  const p = puntuar(combinado.lista, combinado.faltan);
  const texto = comoJson ? JSON.stringify({ ...p, faltan: combinado.faltan, hallazgos: combinado.lista }, null, 2) + '\n' : markdown(resultados, combinado, p);
  if (salida) {
    fs.writeFileSync(salida, texto, 'utf8');
    console.error(`${p.veredicto}${p.provisional ? ' (provisional)' : ''} — ${p.nota}/100 (${p.errores} errores, ${p.avisos} avisos) → ${salida}`);
  } else {
    process.stdout.write(texto);
  }
}

module.exports = { combinar, puntuar, markdown, validar, penalizacion, ordenar, OBLIGATORIOS };
