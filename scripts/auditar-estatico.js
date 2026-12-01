#!/usr/bin/env node
// Auditoría móvil estática: lee HTML y CSS sin abrir la página.
// Uso: node auditar-estatico.js <carpeta|archivo> [...] [--salida informe.json]
// Sin dependencias. Criterios en references/criterios.md (E1–E12).
'use strict';

const fs = require('fs');
const path = require('path');

const VERSION = '1.0.0';
const IGNORAR = new Set(['node_modules', '.git', '.next', 'dist', 'build', 'coverage', '.cache']);

// ---------- utilidades ----------

function listarArchivos(entrada, lista) {
  const st = fs.statSync(entrada);
  if (st.isDirectory()) {
    for (const nombre of fs.readdirSync(entrada)) {
      if (IGNORAR.has(nombre) || nombre.startsWith('.')) continue; // carpetas ocultas: .git, .claude/worktrees…
      listarArchivos(path.join(entrada, nombre), lista);
    }
  } else if (/\.(html?|css)$/i.test(entrada)) {
    lista.push(entrada);
  }
  return lista;
}

function indiceDeLineas(texto) {
  const inicios = [0];
  for (let i = 0; i < texto.length; i++) if (texto[i] === '\n') inicios.push(i + 1);
  return (pos) => {
    let lo = 0, hi = inicios.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (inicios[mid] <= pos) lo = mid; else hi = mid - 1;
    }
    return lo + 1;
  };
}

// Sustituye comentarios por espacios para no mover las posiciones.
function quitarComentariosCss(t) {
  return t.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}

function atributos(etiqueta) {
  const attrs = {};
  const re = /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  const cuerpo = etiqueta.replace(/^<\w+/, '').replace(/\/?>$/, '');
  let m;
  while ((m = re.exec(cuerpo))) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return attrs;
}

function leerViewport(content) {
  const datos = {};
  for (const par of String(content).split(/[,;]/)) {
    const [k, v] = par.split('=').map((s) => (s || '').trim().toLowerCase());
    if (k) datos[k] = v ?? '';
  }
  return datos;
}

// ---------- análisis de CSS ----------
// Devuelve reglas planas: { selector, decls:[{prop, valor, linea}], media:[condiciones], linea }
// Entiende reglas anidadas simples (`.a { .b {…} &:hover {…} @media (…) {…} }`), comillas y paréntesis.

const AT_CONDICION = /^(media|supports|layer|container|document|scope)$/i;

function partirNivelCero(texto, separador) {
  const partes = [];
  let prof = 0, ini = 0;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (c === '(' || c === '[') prof++;
    else if (c === ')' || c === ']') prof = Math.max(0, prof - 1);
    else if (prof === 0 && (separador === ' ' ? /\s/.test(c) : c === separador)) {
      partes.push(texto.slice(ini, i));
      ini = i + 1;
    }
  }
  partes.push(texto.slice(ini));
  return partes.map((p) => p.trim()).filter(Boolean);
}

function combinarSelector(padre, hijo) {
  const padres = partirNivelCero(padre, ',');
  const hijos = partirNivelCero(hijo, ',');
  const res = [];
  for (const h of hijos) for (const p of padres) res.push(h.includes('&') ? h.replace(/&/g, p) : `${p} ${h}`);
  return res.join(', ');
}

function analizarCss(textoOriginal, desplazamiento, lineaDe) {
  const t = quitarComentariosCss(textoOriginal);
  const reglas = [];
  const linea = (pos) => lineaDe(desplazamiento + pos);
  const saltarCadena = (i) => {
    const cierre = t.indexOf(t[i], i + 1);
    return cierre === -1 ? t.length : cierre + 1;
  };
  // Índice del '}' que cierra el bloque abierto justo antes de `ini`.
  const cierreDe = (ini) => {
    let prof = 1;
    for (let i = ini; i < t.length; i++) {
      const c = t[i];
      if (c === '"' || c === "'") { i = saltarCadena(i) - 1; continue; }
      if (c === '{') prof++;
      else if (c === '}' && --prof === 0) return i;
    }
    return t.length;
  };
  const declaracion = (a, b, ctx) => {
    if (!ctx.regla) return;
    const trozo = t.slice(a, b);
    const dos = trozo.indexOf(':');
    if (dos <= 0) return;
    const prop = trozo.slice(0, dos).trim().toLowerCase();
    const valor = trozo.slice(dos + 1).trim();
    if (!prop || /\s/.test(prop)) return;
    ctx.regla.decls.push({ prop, valor, linea: linea(a + trozo.search(/\S|$/)) });
  };
  const bloque = (ini, fin, ctx) => {
    let pre = ini, paren = 0, i = ini;
    while (i < fin) {
      const c = t[i];
      if (c === '"' || c === "'") { i = saltarCadena(i); continue; }
      if (c === '(') paren++;
      else if (c === ')') paren = Math.max(0, paren - 1);
      else if (paren === 0 && c === ';') { declaracion(pre, i, ctx); pre = i + 1; }
      else if (paren === 0 && c === '{') {
        const preludio = t.slice(pre, i).trim();
        const posPre = pre + t.slice(pre, i).search(/\S|$/);
        const j = cierreDe(i + 1);
        if (preludio.startsWith('@')) {
          const nombre = (preludio.match(/^@([\w-]+)/) || [])[1] || '';
          if (AT_CONDICION.test(nombre)) {
            const media = [...ctx.media, preludio.toLowerCase()];
            // Dentro de una regla, un @media anidado crea una regla con el mismo selector y la condición añadida.
            const regla = ctx.selector ? { selector: ctx.selector, decls: [], media, linea: linea(posPre) } : null;
            if (regla) reglas.push(regla);
            bloque(i + 1, j, { selector: ctx.selector, media, regla });
          } // @keyframes, @font-face, @page…: se saltan.
        } else if (preludio) {
          const selector = ctx.selector ? combinarSelector(ctx.selector, preludio) : preludio;
          const regla = { selector, decls: [], media: ctx.media, linea: linea(posPre) };
          reglas.push(regla);
          bloque(i + 1, j, { selector, media: ctx.media, regla });
        }
        i = j + 1;
        pre = i;
        continue;
      }
      i++;
    }
    declaracion(pre, fin, ctx);
  };
  bloque(0, t.length, { selector: null, media: [], regla: null });
  return reglas;
}

const enEscritorio = (media) => media.some((m) => /min-width/.test(m) && !/max-width/.test(m));

// ---------- valores CSS como intervalos ----------
// Cada valor se convierte en [mínimo, máximo] posibles en un móvil de 360 px (1rem = 1em = 16 px).
// Lo que no se puede saber (%, calc(), var(), vh…) es [-∞, +∞] y nunca dispara un aviso.
const REM_PX = 16;
const ANCHO_MOVIL = 360;
const DESCONOCIDO = Object.freeze({ lo: -Infinity, hi: Infinity });

function intervalo(valor) {
  const v = String(valor).replace(/!important/i, '').trim().toLowerCase();
  const f = v.match(/^(clamp|min|max)\((.*)\)$/s);
  if (f) {
    const args = partirNivelCero(f[2], ',').map(intervalo);
    if (f[1] === 'clamp') {
      if (args.length !== 3) return DESCONOCIDO;
      const [a, b, c] = args;
      return { lo: Math.max(a.lo, Math.min(b.lo, c.lo)), hi: Math.max(a.hi, Math.min(b.hi, c.hi)) };
    }
    if (!args.length) return DESCONOCIDO;
    const op = f[1] === 'min' ? Math.min : Math.max;
    return { lo: op(...args.map((x) => x.lo)), hi: op(...args.map((x) => x.hi)) };
  }
  const m = v.match(/^(-?\d*\.?\d+)(px|rem|em|vw)?$/);
  if (!m) return DESCONOCIDO;
  const n = parseFloat(m[1]);
  if (!m[2]) return n === 0 ? { lo: 0, hi: 0 } : DESCONOCIDO;
  const px = m[2] === 'px' ? n : m[2] === 'vw' ? (n * ANCHO_MOVIL) / 100 : n * REM_PX;
  return { lo: px, hi: px };
}

const formatoIntervalo = (iv) => (iv.lo === iv.hi ? `${iv.lo} px` : `entre ${iv.lo} y ${iv.hi} px`);

// Tamaño de letra dentro del atajo `font:` ([estilo] [variante] [grosor] tamaño[/interlineado] familia).
function tamanoDeFont(valor) {
  for (const tok of partirNivelCero(String(valor).replace(/!important/i, ''), ' ')) {
    const tam = tok.split('/')[0];
    if (/^(clamp|min|max)\(/i.test(tam) || /^-?\d*\.?\d+(px|rem|em|vw|%)$/i.test(tam)) return tam;
  }
  return null;
}

// ---------- árbol HTML mínimo (para E9) ----------
// Lee las etiquetas del HTML y guarda, para cada elemento, su etiqueta, id, clases, estilo en línea y antecesores.
const VACIOS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

function elementosHtml(texto) {
  const limpio = texto
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const pila = [];
  const lista = [];
  for (const m of limpio.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*)>/g)) {
    const tag = m[2].toLowerCase();
    if (m[1]) {
      const i = pila.map((e) => e.tag).lastIndexOf(tag);
      if (i >= 0) pila.length = i;
      continue;
    }
    const a = atributos(`<${tag}${m[3]}>`);
    const el = { tag, id: a.id || '', clases: new Set(String(a.class || '').split(/\s+/).filter(Boolean)), style: a.style || '', padres: [...pila] };
    lista.push(el);
    if (!VACIOS.has(tag) && !/\/\s*$/.test(m[3])) pila.push(el);
  }
  return lista;
}

// ¿El elemento cumple el último compuesto de un selector (etiqueta, #id, .clases)?
// Aproximación: se ignoran pseudoclases y atributos, y no se comprueban los combinadores anteriores.
function cumpleCompuesto(el, compuesto) {
  const c = compuesto.replace(/::?[\w-]+(\([^)]*\))?/g, '').replace(/\[[^\]]*\]/g, '').trim();
  const m = c.match(/^([a-zA-Z][\w-]*|\*)?((?:[.#][\w-]+)*)$/);
  if (!m || (!m[1] && !m[2])) return false;
  if (m[1] && m[1] !== '*' && m[1].toLowerCase() !== el.tag) return false;
  for (const p of m[2].match(/[.#][\w-]+/g) || []) {
    if (p[0] === '#' ? el.id !== p.slice(1) : !el.clases.has(p.slice(1))) return false;
  }
  return true;
}

const ultimoCompuesto = (selector) => (selector.trim().split(/\s*[\s>+~]\s*/).pop() || '');
const SEMANTICAS = new Set(['table', 'pre', 'code']);

// Valor de `bottom` dentro del atajo `inset` (1–4 valores, como margin).
function bottomDeInset(valor) {
  const v = partirNivelCero(String(valor), ' ');
  return v.length >= 3 ? v[2] : v[0];
}


// ---------- auditoría ----------

function auditar(entradas) {
  const hallazgos = [];
  const archivos = [];
  for (const e of entradas) listarArchivos(path.resolve(e), archivos);
  const raiz = entradas.length === 1 && fs.statSync(entradas[0]).isDirectory()
    ? path.resolve(entradas[0]) : process.cwd();
  const rel = (f) => path.relative(raiz, f).split(path.sep).join('/') || path.basename(f);
  const anotar = (id, gravedad, archivo, linea, mensaje, evidencia) =>
    hallazgos.push({ id, gravedad, archivo: rel(archivo), linea, mensaje, evidencia: evidencia ? String(evidencia).slice(0, 160) : undefined });

  const reglasPorArchivo = []; // {archivo, reglas}
  const elementos = [];        // árbol HTML de todos los archivos (E9)
  const metasCover = [];       // {archivo, linea}
  let hayEnvSafeArea = false;

  for (const archivo of archivos) {
    let texto;
    try { texto = fs.readFileSync(archivo, 'utf8'); } catch { continue; }
    const lineaDe = indiceDeLineas(texto);
    if (/env\(\s*safe-area-inset/i.test(texto)) hayEnvSafeArea = true;

    if (/\.css$/i.test(archivo)) {
      reglasPorArchivo.push({ archivo, reglas: analizarCss(texto, 0, lineaDe) });
      continue;
    }

    // --- HTML ---
    const esDocumento = /<head[\s>]|<html[\s>]/i.test(texto);
    elementos.push(...elementosHtml(texto));

    // CSS de los <style>
    const reStyle = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
    let ms;
    const reglasHtml = [];
    while ((ms = reStyle.exec(texto))) {
      const off = ms.index + ms[0].indexOf('>') + 1;
      reglasHtml.push(...analizarCss(ms[1], off, lineaDe));
    }
    if (reglasHtml.length) reglasPorArchivo.push({ archivo, reglas: reglasHtml });

    // E1/E2/E6/E12: meta
    const metas = [...texto.matchAll(/<meta\b[^>]*>/gi)].map((m) => ({ a: atributos(m[0]), linea: lineaDe(m.index), raw: m[0] }));
    const vp = metas.find((m) => (m.a.name || '').toLowerCase() === 'viewport');
    if (esDocumento) {
      if (!vp) {
        anotar('E1', 'error', archivo, 1, 'Falta <meta name="viewport">: el móvil pinta la página a ~980 px y la encoge.');
      } else {
        const d = leerViewport(vp.a.content || '');
        if (d.width !== 'device-width') {
          anotar('E1', 'error', archivo, vp.linea, 'El viewport no usa width=device-width.', vp.raw);
        }
        const ms2 = d['maximum-scale'] !== undefined ? parseFloat(d['maximum-scale']) : null;
        if (d['user-scalable'] === 'no' || d['user-scalable'] === '0') {
          anotar('E2', 'error', archivo, vp.linea, 'user-scalable=no impide ampliar el texto (WCAG 1.4.4).', vp.raw);
        } else if (ms2 !== null && !Number.isNaN(ms2) && ms2 < 2) {
          anotar('E2', 'error', archivo, vp.linea, `maximum-scale=${ms2} impide ampliar al 200 % (WCAG 1.4.4).`, vp.raw);
        } else if (ms2 !== null && !Number.isNaN(ms2) && ms2 < 5) {
          anotar('E2', 'aviso', archivo, vp.linea, `maximum-scale=${ms2}: Lighthouse lo marca por debajo de 5.`, vp.raw);
        }
        if (d['viewport-fit'] === 'cover') metasCover.push({ archivo, linea: vp.linea, raw: vp.raw });
      }
      if (!metas.some((m) => (m.a.name || '').toLowerCase() === 'theme-color')) {
        anotar('E12', 'info', archivo, 1, 'Falta <meta name="theme-color">: la barra del navegador no toma el color de la marca.');
      }
    }

    // E3: input number sin inputmode
    for (const m of texto.matchAll(/<input\b[^>]*>/gi)) {
      const a = atributos(m[0]);
      if ((a.type || '').toLowerCase() === 'number' && a.inputmode === undefined) {
        anotar('E3', 'aviso', archivo, lineaDe(m.index),
          'type="number" sin inputmode: con decimales con coma, algunos teclados no la ofrecen. Mejor type="text" inputmode="decimal".', m[0]);
      }
    }

    // E8: img sin dimensiones
    for (const m of texto.matchAll(/<img\b[^>]*>/gi)) {
      const a = atributos(m[0]);
      const conRatio = /aspect-ratio/i.test(a.style || '');
      if ((a.width === undefined || a.height === undefined) && !conRatio) {
        anotar('E8', 'aviso', archivo, lineaDe(m.index), '<img> sin width y height: la página salta al cargar la imagen (CLS).', m[0]);
      }
    }
  }

  // --- contenedores con scroll horizontal (E9) ---
  // En overflow-x el valor es el eje x; en el atajo overflow, el primer valor es el eje x.
  const desliza = (valor) => /^(auto|scroll)\b/.test(String(valor).trim());
  const compuestosScroll = [];
  for (const { reglas } of reglasPorArchivo) {
    for (const r of reglas) {
      if (enEscritorio(r.media)) continue;
      if (r.decls.some((d) => (d.prop === 'overflow-x' || d.prop === 'overflow') && desliza(d.valor))) {
        compuestosScroll.push(...partirNivelCero(r.selector, ',').map(ultimoCompuesto));
      }
    }
  }
  const esContenedorScroll = (el) =>
    /overflow(-x)?\s*:\s*(auto|scroll)/i.test(el.style) || compuestosScroll.some((c) => cumpleCompuesto(el, c));
  // Clasifica un selector de E9: 'dentro' (todos sus elementos van en un contenedor con scroll horizontal),
  // 'semantica' (tablas, pre o code sin contenedor detectado) o 'normal'.
  const claseE9 = (selector) => {
    const compuestos = partirNivelCero(selector, ',').map(ultimoCompuesto);
    const hallados = elementos.filter((el) => compuestos.some((c) => cumpleCompuesto(el, c)));
    if (!hallados.length) {
      return compuestos.every((c) => SEMANTICAS.has((c.match(/^[a-zA-Z][\w-]*/) || [''])[0].toLowerCase())) ? 'semantica' : 'normal';
    }
    const dentro = (el) => el.padres.some(esContenedorScroll);
    if (hallados.every(dentro)) return 'dentro';
    if (hallados.every((el) => dentro(el) || SEMANTICAS.has(el.tag))) return 'semantica';
    return 'normal';
  };

  // --- comprobaciones de CSS ---
  const candidatosE7 = [];
  for (const { archivo, reglas } of reglasPorArchivo) {
    const hover = [];
    for (const r of reglas) {
      const get = (p) => r.decls.filter((d) => d.prop === p);
      const valores = r.decls.map((d) => d.valor).join(' ');
      const escritorio = enEscritorio(r.media);

      // E4
      const vh = r.decls.find((d) => /(^|[^\w.])100vh\b/.test(d.valor));
      if (vh && !/\b\d*\.?\d+(dvh|svh|lvh)\b/.test(valores)) {
        anotar('E4', 'aviso', archivo, vh.linea, '100vh sin alternativa en dvh/svh: en el móvil la barra del navegador tapa el final.', `${r.selector} { ${vh.prop}: ${vh.valor} }`);
      }

      // E5 (se agrupa por archivo)
      if (/:hover\b/.test(r.selector) && !r.media.some((m) => /hover\s*:\s*hover/.test(m))) hover.push(r.linea);

      // E7 (se decide al final)
      const pos = get('position').find((d) => /^fixed\b/i.test(d.valor));
      const abajo = get('bottom').length || get('inset').some((d) => !/^auto$/i.test(bottomDeInset(d.valor)));
      if (pos && abajo && !/safe-area-inset-bottom/.test(valores)) {
        candidatosE7.push({ archivo, linea: pos.linea, selector: r.selector });
      }

      // E9
      if (!escritorio) {
        const limitada = get('max-width').some((d) => /100%|100vw/.test(d.valor));
        for (const d of r.decls) {
          if (d.prop !== 'width' && d.prop !== 'min-width') continue;
          const iv = intervalo(d.valor);
          if (!(iv.lo > ANCHO_MOVIL) || (d.prop === 'width' && limitada)) continue;
          const px = formatoIntervalo(iv);
          // Se mira el HTML real: dentro de un contenedor con scroll horizontal no desborda la página;
          // una tabla, pre o code sin ese contenedor solo se marca para revisar.
          const clase = claseE9(r.selector);
          if (clase === 'dentro') continue;
          if (clase === 'semantica') {
            anotar('E9', 'info', archivo, d.linea, `${d.prop}: ${px} en una tabla o bloque de código sin contenedor con scroll horizontal detectado: comprueba que no desborda.`, `${r.selector} { ${d.prop}: ${d.valor} }`);
          } else {
            anotar('E9', 'aviso', archivo, d.linea, `${d.prop}: ${px} en un móvil de 360 px, fuera de @media (min-width): provoca scroll lateral.`, `${r.selector} { ${d.prop}: ${d.valor} }`);
          }
        }
      }

      // E10
      if (!escritorio) {
        for (const d of r.decls) {
          const tam = d.prop === 'font-size' ? d.valor : d.prop === 'font' ? tamanoDeFont(d.valor) : null;
          if (!tam) continue;
          const iv = intervalo(tam);
          // Solo si es seguro que queda por debajo del mínimo de Apple (11 pt) en un móvil.
          if (iv.hi > 0 && iv.hi < 11) {
            anotar('E10', 'aviso', archivo, d.linea, `${d.prop}: ${tam} = ${formatoIntervalo(iv)} en móvil: por debajo del mínimo de Apple (11 pt).`, `${r.selector} { ${d.prop}: ${d.valor} }`);
          }
        }
      }

      // E11
      const sels = r.selector.split(',').map((s) => s.trim().toLowerCase());
      if (sels.some((s) => s === 'html' || s === 'body')) {
        const ov = r.decls.find((d) => (d.prop === 'overflow-x' && /hidden|clip/.test(d.valor)) || (d.prop === 'overflow' && /^(hidden|clip)\b/.test(d.valor)));
        if (ov) {
          const rompeSticky = /hidden/.test(ov.valor) ? ' y rompe position: sticky' : '';
          anotar('E11', 'info', archivo, ov.linea, `${ov.prop}: ${ov.valor} en ${r.selector}: oculta el scroll lateral en vez de arreglarlo${rompeSticky}.`);
        }
      }
    }
    if (hover.length) {
      anotar('E5', 'info', archivo, hover[0], `${hover.length} regla(s) :hover fuera de @media (hover: hover): en táctil el estado se queda pegado. Líneas: ${hover.slice(0, 8).join(', ')}${hover.length > 8 ? '…' : ''}.`);
    }
  }

  // E6/E7 dependen de que haya viewport-fit=cover
  if (metasCover.length) {
    if (!hayEnvSafeArea) {
      for (const m of metasCover) {
        anotar('E6', 'error', m.archivo, m.linea, 'viewport-fit=cover sin ningún env(safe-area-inset-*): el contenido se mete bajo la muesca.', m.raw);
      }
    }
    for (const c of candidatosE7) {
      anotar('E7', 'aviso', c.archivo, c.linea, 'Barra fija abajo sin env(safe-area-inset-bottom): queda bajo la barra de inicio del iPhone.', c.selector);
    }
  }

  hallazgos.sort((a, b) => a.archivo.localeCompare(b.archivo) || a.linea - b.linea || a.id.localeCompare(b.id));
  const resumen = { error: 0, aviso: 0, info: 0 };
  for (const h of hallazgos) resumen[h.gravedad]++;
  // Ruta relativa: el JSON no debe llevar la ruta personal del equipo (nombre de usuario).
  const raizRel = (path.relative(process.cwd(), raiz) || '.').split(path.sep).join('/');
  return { herramienta: 'auditoria-movil', tipo: 'estatico', version: VERSION, raiz: raizRel, archivos: archivos.length, resumen, hallazgos };
}

// ---------- CLI ----------

if (require.main === module) {
  const args = process.argv.slice(2);
  const iSal = args.indexOf('--salida');
  const salida = iSal >= 0 ? args[iSal + 1] : null;
  const entradas = args.filter((a, i) => iSal < 0 || (i !== iSal && i !== iSal + 1));
  if (!entradas.length) {
    console.error('Uso: node auditar-estatico.js <carpeta|archivo> [...] [--salida informe.json]');
    process.exit(2);
  }
  for (const e of entradas) {
    if (!fs.existsSync(e)) { console.error(`No existe: ${e}`); process.exit(2); }
  }
  const informe = auditar(entradas);
  const json = JSON.stringify(informe, null, 2);
  if (salida) fs.writeFileSync(salida, json + '\n', 'utf8');
  else process.stdout.write(json + '\n');
  if (salida) console.error(`Estático: ${informe.archivos} archivos, ${informe.resumen.error} errores, ${informe.resumen.aviso} avisos, ${informe.resumen.info} info → ${salida}`);
}

module.exports = { auditar, analizarCss, intervalo, tamanoDeFont, bottomDeInset, combinarSelector, elementosHtml, cumpleCompuesto };
