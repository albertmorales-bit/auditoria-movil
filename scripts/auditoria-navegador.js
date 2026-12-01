(opciones = {}) => {
  // Auditoría móvil en el navegador (R1–R13). Una sola función flecha: se pega tal cual.
  // Devuelve un objeto JSON con huella de integridad («control»). Criterios y umbrales: references/criterios.md
  const VERSION = '1.1.0';

  // ---------- Funciones puras (sin DOM): se pueden probar en Node con { exponer: true } ----------

  // WCAG 2.5.8: círculo de 24 px de diámetro (radio 12) centrado en el objetivo pequeño.
  const RADIO = 12;
  const circuloCortaRect = (cx, cy, rect) => {
    const px = Math.max(rect.x, Math.min(cx, rect.r));
    const py = Math.max(rect.y, Math.min(cy, rect.b));
    return Math.hypot(cx - px, cy - py) < RADIO - 1e-9;
  };
  const circulosSeCortan = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy) < 2 * RADIO - 1e-9;

  // Microetiqueta: texto corto (≤ 12 caracteres y ≤ 2 palabras), p. ej. «29N», «Nuevo», «IVA».
  const esMicroetiqueta = (texto) => {
    const t = String(texto || '').replace(/\s+/g, ' ').trim();
    return t.length > 0 && t.length <= 12 && t.split(' ').length <= 2;
  };

  // touch-action que deja desplazar en vertical (MDN: auto, manipulation y pan-y lo permiten).
  const permitePanY = (valor) => /\b(auto|manipulation|pan-y|pan-up|pan-down)\b/.test(String(valor || 'auto'));

  // R11: una zona que no deja desplazar en vertical es una trampa (error) si es html/body o si, al hacer scroll,
  // puede llenar la pantalla sin dejar una franja libre de 48 px (objetivo táctil de Material) arriba, abajo o a un lado.
  // Si es grande pero deja sitio para deslizar el dedo fuera de ella, es aviso.
  const FRANJA = 48;
  const clasificarBloqueo = (ancho, alto, vw, vh, raiz) => {
    if (raiz || (ancho > vw - FRANJA && alto > vh - FRANJA)) return 'error';
    if (ancho >= 0.5 * vw && alto >= 0.25 * vh) return 'aviso';
    return null;
  };

  // Separación entre dos cajas que comparten fila o columna. Devuelve null si están en diagonal o se pisan.
  const separacion = (a, b) => {
    const gx = Math.max(a.x, b.x) - Math.min(a.r, b.r);
    const gy = Math.max(a.y, b.y) - Math.min(a.b, b.b);
    if (gx < 0 && gy >= 0) return { eje: 'vertical', hueco: gy, ladoA: a.h, ladoB: b.h };
    if (gy < 0 && gx >= 0) return { eje: 'horizontal', hueco: gx, ladoA: a.w, ladoB: b.w };
    return null;
  };

  // Huella FNV-1a de 32 bits sobre el JSON sin «control» (la misma que scripts/huella.js).
  const fnv1a = (texto) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < texto.length; i++) {
      h ^= texto.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  };

  if (opciones.exponer) return { circuloCortaRect, circulosSeCortan, esMicroetiqueta, permitePanY, clasificarBloqueo, separacion, fnv1a, RADIO };

  // ---------- Medición en la página ----------
  const MAX = Math.max(1, Math.min(50, Number(opciones.max) || 12));
  const doc = document.documentElement;
  const vw = doc.clientWidth;
  const vh = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;
  const sx = window.scrollX, sy = window.scrollY;
  const hallazgos = [];
  const cuenta = {};
  const r1 = (n) => Math.round(n * 10) / 10;

  const resumen = { error: 0, aviso: 0, info: 0 };
  const anotar = (id, gravedad, el, mensaje, datos) => {
    cuenta[id] = (cuenta[id] || 0) + 1;
    resumen[gravedad]++;
    if (cuenta[id] > MAX) return;
    hallazgos.push({ id, gravedad, selector: el ? selectorDe(el) : null, texto: el ? textoDe(el) : undefined, mensaje, datos });
  };

  function selectorDe(el) {
    if (!el || el.nodeType !== 1) return null;
    if (el === doc) return 'html';
    if (el === document.body) return 'body';
    const partes = [];
    let n = el;
    while (n && n.nodeType === 1 && partes.length < 4) {
      let s = n.tagName.toLowerCase();
      if (n.id && /^[A-Za-z][\w-]*$/.test(n.id)) { partes.unshift(s + '#' + n.id); break; }
      const clases = [...n.classList].filter((c) => /^[A-Za-z_][\w-]*$/.test(c)).slice(0, 2);
      if (clases.length) s += '.' + clases.join('.');
      const padre = n.parentElement;
      if (padre) {
        const hermanos = [...padre.children].filter((h) => h.tagName === n.tagName);
        if (hermanos.length > 1) s += `:nth-of-type(${hermanos.indexOf(n) + 1})`;
      }
      partes.unshift(s);
      if (n === document.body) break;
      n = padre;
    }
    return partes.join(' > ');
  }

  function textoDe(el) {
    if (el === doc || el === document.body) return undefined;
    if (el.tagName === 'SELECT') return el.options[el.selectedIndex]?.text.trim().slice(0, 60) || undefined;
    const t = (el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('placeholder'))) || el.innerText || el.value || el.alt || '';
    const limpio = String(t).replace(/\s+/g, ' ').trim();
    return limpio ? limpio.slice(0, 60) : undefined;
  }

  const estilo = (el) => getComputedStyle(el);
  function visible(el) {
    if (!el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 1 && r.height <= 1) return false;
    // Escondido fuera del documento (p. ej. enlace «saltar al contenido» a top: -100px).
    if (r.bottom + sy <= 0 || r.right + sx <= 0) return false;
    // Contenido de un <details> cerrado: el navegador lo oculta sin display: none.
    if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true })) return false;
    const det = el.closest('details:not([open])');
    if (det && !el.closest('summary')) return false;
    let n = el;
    while (n && n.nodeType === 1) {
      const s = estilo(n);
      if (s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse' || parseFloat(s.opacity) === 0) return false;
      if (s.clip === 'rect(0px, 0px, 0px, 0px)' || s.clipPath === 'inset(50%)') return false;
      n = n.parentElement;
    }
    return true;
  }
  const rectDoc = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + sx, y: r.top + sy, w: r.width, h: r.height, r: r.right + sx, b: r.bottom + sy };
  };
  const dentroDeFixed = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) if (estilo(n).position === 'fixed') return true;
    return false;
  };

  const todos = [...document.body.querySelectorAll('*')].filter((el) => !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|svg|path|g|defs|BR|OPTION)$/i.test(el.tagName));
  const visibles = todos.filter(visible);

  // ---------- R9: viewport ----------
  const metaVp = document.querySelector('meta[name="viewport"]');
  if (!metaVp) {
    anotar('R9', 'error', null, 'Falta <meta name="viewport">.');
  } else {
    const c = (metaVp.getAttribute('content') || '').toLowerCase();
    if (!/width\s*=\s*device-width/.test(c)) anotar('R9', 'error', null, 'El viewport no usa width=device-width.', { content: c });
    const ms = (c.match(/maximum-scale\s*=\s*([\d.]+)/) || [])[1];
    if (/user-scalable\s*=\s*(no|0)\b/.test(c)) anotar('R9', 'error', null, 'user-scalable=no impide ampliar (WCAG 1.4.4).', { content: c });
    else if (ms && parseFloat(ms) < 2) anotar('R9', 'error', null, `maximum-scale=${ms} impide ampliar al 200 %.`, { content: c });
  }

  // ---------- R1: scroll lateral ----------
  const anchoDoc = Math.max(doc.scrollWidth, document.body.scrollWidth);
  const conScrollPropio = (el) => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const ox = estilo(n).overflowX;
      if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return true;
    }
    return false;
  };
  const fuera = visibles.filter((el) => {
    const r = el.getBoundingClientRect();
    return (r.right > vw + 1 || r.left < -1) && !dentroDeFixed(el) && !conScrollPropio(el);
  });
  const fueraSet = new Set(fuera);
  const culpables = fuera.filter((el) => !fueraSet.has(el.parentElement));
  for (const el of culpables) {
    const r = el.getBoundingClientRect();
    anotar('R1', 'error', el, `Se sale ${r1(Math.max(r.right - vw, -r.left))} px del ancho de pantalla (${vw} px): provoca scroll lateral.`, { izquierda: r1(r.left), derecha: r1(r.right), ancho: r1(r.width) });
  }
  const scrollLateral = anchoDoc > vw + 1;

  // ---------- R2: objetivos táctiles ----------
  const selObjetivos = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="tab"], [role="switch"], [role="menuitem"], [onclick], [tabindex]:not([tabindex="-1"])';
  const objetivos = [];
  for (const el of document.body.querySelectorAll(selObjetivos)) {
    if (el.disabled) continue;
    let rect = null;
    const tipo = (el.getAttribute('type') || '').toLowerCase();
    if (el.tagName === 'INPUT' && (tipo === 'checkbox' || tipo === 'radio')) {
      // La etiqueta también se toca: se mide la unión.
      const etiquetas = [...(el.labels || [])].filter(visible);
      const cajas = [...etiquetas, ...(visible(el) ? [el] : [])].map(rectDoc);
      if (!cajas.length) continue;
      const x = Math.min(...cajas.map((c) => c.x)), y = Math.min(...cajas.map((c) => c.y));
      const r = Math.max(...cajas.map((c) => c.r)), b = Math.max(...cajas.map((c) => c.b));
      rect = { x, y, r, b, w: r - x, h: b - y };
    } else {
      if (!visible(el)) continue;
      if (el.tagName === 'LABEL') continue;
      rect = rectDoc(el);
    }
    // Excepción inline (WCAG 2.5.8): enlace dentro de un texto más largo.
    if (el.tagName === 'A' && estilo(el).display === 'inline') {
      const bloque = el.closest('p, li, td, dd, blockquote, figcaption, span, label');
      if (bloque && bloque.textContent.trim().length > el.textContent.trim().length + 10) continue;
    }
    const lado = Math.min(rect.w, rect.h);
    objetivos.push({ el, rect, lado, pequeno: lado < 24, cx: rect.x + rect.w / 2, cy: rect.y + rect.h / 2, fijo: dentroDeFixed(el) });
    if (objetivos.length >= 800) break;
  }
  const contiene = (a, b) => a.contains(b) || b.contains(a) || (b.labels && [...b.labels].includes(a)) || (a.labels && [...a.labels].includes(b));
  const comparables = (a, b) => a !== b && a.fijo === b.fijo && !contiene(a.el, b.el);
  for (const o of objetivos) {
    if (o.lado >= 44) continue;
    const datos = { ancho: r1(o.rect.w), alto: r1(o.rect.h) };
    if (o.pequeno) {
      // WCAG 2.5.8: el círculo de 24 px no puede cortar otro objetivo ni el círculo de otro objetivo pequeño.
      const choque = objetivos.find((p) => comparables(p, o) && (circuloCortaRect(o.cx, o.cy, p.rect) || (p.pequeno && circulosSeCortan(o, p))));
      if (choque) {
        anotar('R2a', 'error', o.el, `Objetivo de ${datos.ancho}×${datos.alto} px: su círculo de 24 px corta otro objetivo (WCAG 2.5.8).`, { ...datos, vecino: selectorDe(choque.el) });
        continue;
      }
    }
    if (o.lado < 28) anotar('R2b', 'aviso', o.el, `Objetivo de ${datos.ancho}×${datos.alto} px: por debajo del mínimo de Apple (28 pt).`, datos);
    else anotar('R2b', 'info', o.el, `Objetivo de ${datos.ancho}×${datos.alto} px: por debajo de 44 px (Apple por defecto, WCAG 2.5.5 AAA).`, datos);
  }
  const vistos = new Set();
  for (let i = 0; i < objetivos.length; i++) {
    for (let j = i + 1; j < objetivos.length; j++) {
      const a = objetivos[i], b = objetivos[j];
      // Un elemento fijo (banner, barra) y uno que se desplaza solo coinciden según el scroll: no se comparan.
      if (!comparables(a, b)) continue;
      const ix = Math.min(a.rect.r, b.rect.r) - Math.max(a.rect.x, b.rect.x);
      const iy = Math.min(a.rect.b, b.rect.b) - Math.max(a.rect.y, b.rect.y);
      if (ix > 1 && iy > 1) {
        const clave = selectorDe(a.el) + '|' + selectorDe(b.el);
        if (vistos.has(clave)) continue;
        vistos.add(clave);
        anotar('R2c', 'error', a.el, `Se pisa con otro objetivo táctil (${r1(ix)}×${r1(iy)} px en común).`, { otro: selectorDe(b.el) });
      }
    }
  }

  // ---------- R3: letra de los campos < 16 px ----------
  const noTexto = /^(checkbox|radio|range|button|submit|reset|color|file|image|hidden)$/;
  for (const el of document.body.querySelectorAll('input, select, textarea')) {
    if (el.tagName === 'INPUT' && noTexto.test((el.type || '').toLowerCase())) continue;
    if (el.readOnly || el.disabled || !visible(el)) continue;
    const fs = parseFloat(estilo(el).fontSize);
    if (fs < 16) anotar('R3', 'error', el, `Letra del campo a ${r1(fs)} px: Safari en iOS amplía la página al tocarlo (necesita ≥ 16 px).`, { fontSize: r1(fs) });
  }

  // ---------- R4: texto pequeño (microetiquetas aparte) ----------
  const lectura = /^(P|LI|TD|DD|BLOCKQUOTE)$/;
  const yaR4 = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeValue.trim().length >= 2 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  let nodo;
  while ((nodo = walker.nextNode())) {
    const p = nodo.parentElement;
    if (!p || yaR4.has(p) || /^(SCRIPT|STYLE|NOSCRIPT|OPTION|TEMPLATE)$/.test(p.tagName)) continue;
    yaR4.add(p);
    if (!visible(p)) continue;
    const fs = parseFloat(estilo(p).fontSize);
    const texto = p.textContent.replace(/\s+/g, ' ').trim();
    if (esMicroetiqueta(texto)) {
      if (fs < 11) anotar('R4c', 'aviso', p, `Microetiqueta a ${r1(fs)} px: por debajo del mínimo de Apple (11 pt).`, { fontSize: r1(fs) });
    } else if (fs < 11) {
      anotar('R4a', 'error', p, `Texto a ${r1(fs)} px: por debajo del mínimo de Apple (11 pt), ilegible en un móvil.`, { fontSize: r1(fs) });
    } else if (fs < 14 && (lectura.test(p.tagName) || texto.length >= 40)) {
      anotar('R4b', 'aviso', p, `Texto de lectura a ${r1(fs)} px: cansa en móvil (recomendado ≥ 14 px).`, { fontSize: r1(fs) });
    }
  }

  // ---------- R5: texto recortado ----------
  const lienzo = document.createElement('canvas').getContext('2d');
  const medir = (texto, s) => {
    lienzo.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    return lienzo.measureText(texto).width;
  };
  const anchoUtil = (el, s, flecha) => el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - flecha;
  for (const el of visibles) {
    if (/^(SELECT|INPUT|TEXTAREA|CANVAS|IMG|VIDEO|IFRAME|svg)$/i.test(el.tagName)) continue;
    const tieneTexto = [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
    if (!tieneTexto || el.scrollWidth <= el.clientWidth + 1) continue;
    const s = estilo(el);
    if (!/hidden|clip/.test(s.overflowX) && !/hidden|clip/.test(s.overflow)) continue;
    if (s.textOverflow === 'ellipsis') anotar('R5b', 'aviso', el, 'Texto cortado con «…»: confirma que no se pierde información.', { visible: el.clientWidth, necesario: el.scrollWidth });
    else anotar('R5a', 'error', el, 'Texto recortado sin ningún indicador: parte del texto no se ve.', { visible: el.clientWidth, necesario: el.scrollWidth });
  }
  for (const el of document.body.querySelectorAll('select')) {
    if (!visible(el) || el.multiple || Number(el.size) > 1) continue;
    const s = estilo(el);
    const flecha = s.appearance === 'none' || s.webkitAppearance === 'none' ? 0 : 24;
    const util = anchoUtil(el, s, flecha);
    const elegido = el.options[el.selectedIndex];
    if (elegido && medir(elegido.text, s) > util + 1) {
      anotar('R5c', 'error', el, `El desplegable corta la opción elegida «${elegido.text.slice(0, 40)}».`, { textoPx: r1(medir(elegido.text, s)), utilPx: r1(util) });
    } else {
      const larga = [...el.options].map((o) => o.text).sort((a, b) => medir(b, s) - medir(a, s))[0];
      if (larga && medir(larga, s) > util + 1) anotar('R5d', 'aviso', el, `Al elegir «${larga.slice(0, 40)}» el desplegable la cortará.`, { textoPx: r1(medir(larga, s)), utilPx: r1(util) });
    }
  }
  for (const el of document.body.querySelectorAll('input[placeholder], textarea[placeholder]')) {
    if (!visible(el) || el.value) continue;
    const s = estilo(el);
    const ph = el.getAttribute('placeholder');
    const util = anchoUtil(el, s, 0);
    if (ph && el.tagName === 'INPUT' && medir(ph, s) > util + 1) anotar('R5e', 'aviso', el, `El texto de ejemplo «${ph.slice(0, 40)}» no cabe en el campo.`, { textoPx: r1(medir(ph, s)), utilPx: r1(util) });
  }

  // ---------- R6: elementos fijos que tapan ----------
  let areaFija = 0;
  const fijos = [];
  for (const el of visibles) {
    if (estilo(el).position !== 'fixed') continue;
    if (el.parentElement && dentroDeFixed(el.parentElement)) continue;
    const r = el.getBoundingClientRect();
    const w = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
    const h = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
    if (w * h < 1) continue;
    areaFija += w * h;
    fijos.push({ selector: selectorDe(el), alto: r1(h), pct: r1((w * h) / (vw * vh) * 100) });
  }
  const pctFijo = Math.min(100, (areaFija / (vw * vh)) * 100);
  if (pctFijo > 25) {
    anotar('R6', pctFijo > 40 ? 'error' : 'aviso', null, `Los elementos fijos tapan el ${Math.round(pctFijo)} % de la pantalla.`, { fijos });
  }

  // ---------- R7: canvas ----------
  for (const c of document.body.querySelectorAll('canvas')) {
    if (!visible(c)) continue;
    const r = c.getBoundingClientRect();
    if (r.width < 50) continue;
    const proporcion = c.width / (r.width * dpr);
    const datos = { internoPx: c.width, pantallaPx: r1(r.width), dpr, proporcion: Math.round(proporcion * 100) / 100 };
    if (proporcion < 0.9) anotar('R7a', 'aviso', c, `Canvas borroso: dibuja a ${c.width} px y se muestra a ${r1(r.width * dpr)} px reales.`, datos);
    else if (proporcion > 2) anotar('R7b', 'aviso', c, `Canvas encogido ×${datos.proporcion}: la letra dibujada sale más pequeña de lo previsto.`, datos);
  }

  // ---------- R8: imágenes ----------
  for (const img of document.body.querySelectorAll('img')) {
    if (!img.complete || !img.naturalWidth || !visible(img)) continue;
    if (/\.svg(\?|#|$)/i.test(img.currentSrc || img.src)) continue;
    const r = img.getBoundingClientRect();
    if (r.width < 24) continue;
    const necesario = r.width * dpr;
    const datos = { naturalPx: img.naturalWidth, pantallaPx: r1(r.width), dpr };
    if (img.naturalWidth > necesario * 2.5) anotar('R8a', 'aviso', img, `Imagen de ${img.naturalWidth} px mostrada a ${r1(r.width)} px: descarga de más en datos móviles (usa srcset).`, datos);
    else if (dpr >= 2 && img.naturalWidth < necesario * 0.7) anotar('R8b', 'aviso', img, `Imagen de ${img.naturalWidth} px para ${r1(necesario)} px reales: se ve borrosa.`, datos);
  }

  // ---------- R10: contenedores con scroll lateral ----------
  for (const el of visibles) {
    const ox = estilo(el).overflowX;
    if ((ox === 'auto' || ox === 'scroll') && el.scrollWidth > el.clientWidth + 1 && el !== doc && el !== document.body) {
      anotar('R10', 'info', el, 'Contenedor que se desliza en horizontal: confirma a mano que se nota (sombra, flecha, fila cortada).', { visible: el.clientWidth, contenido: el.scrollWidth });
    }
  }

  // ---------- R11: touch-action que bloquea el scroll vertical ----------
  const bloqueados = new Set();
  for (const el of [doc, document.body, ...visibles]) {
    const ta = estilo(el).touchAction;
    if (permitePanY(ta)) continue;
    bloqueados.add(el);
    if (el.parentElement && bloqueados.has(el.parentElement)) continue; // solo el más externo
    const r = el.getBoundingClientRect();
    const raiz = el === doc || el === document.body;
    const tipo = clasificarBloqueo(r.width, r.height, vw, vh, raiz);
    const datos = { touchAction: ta, ancho: r1(r.width), alto: r1(r.height) };
    if (tipo === 'error') anotar('R11', 'error', el, `touch-action: ${ta} en una zona de ${datos.ancho}×${datos.alto} px que puede llenar la pantalla: el usuario se queda sin sitio para desplazarse en vertical.`, datos);
    else if (tipo === 'aviso') anotar('R11', 'aviso', el, `touch-action: ${ta} en una zona de ${datos.ancho}×${datos.alto} px: el scroll vertical no arranca si el gesto empieza ahí (queda sitio fuera para desplazarse).`, datos);
  }

  // ---------- R12: elementos sticky que tapan al quedarse pegados ----------
  let areaSticky = 0;
  const pegados = [];
  const scrollPropioY = (el) => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const s = estilo(n);
      if (/auto|scroll|hidden/.test(s.overflowY) || /auto|scroll|hidden/.test(s.overflowX)) return true;
    }
    return false;
  };
  for (const el of visibles) {
    const s = estilo(el);
    if (s.position !== 'sticky' || (s.top === 'auto' && s.bottom === 'auto')) continue;
    if (scrollPropioY(el)) continue; // se pega dentro de su propio contenedor, no en la pantalla
    let padreSticky = false;
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) if (estilo(n).position === 'sticky') padreSticky = true;
    if (padreSticky) continue;
    const r = el.getBoundingClientRect();
    const padre = el.parentElement ? el.parentElement.getBoundingClientRect() : r;
    if (padre.height < r.height + 0.25 * vh) continue; // apenas llega a quedarse pegado
    const w = Math.min(r.width, vw), h = Math.min(r.height, vh);
    areaSticky += w * h;
    pegados.push({ selector: selectorDe(el), alto: r1(h), pct: r1((w * h) / (vw * vh) * 100) });
  }
  const pctSticky = Math.min(100, (areaSticky / (vw * vh)) * 100);
  if (pctSticky > 20) {
    anotar('R12', pctSticky > 35 ? 'error' : 'aviso', null, `Los elementos sticky tapan el ${Math.round(pctSticky)} % de la pantalla al quedarse pegados (más ${Math.round(pctFijo)} % de elementos fijos).`, { pegados, pctFijos: r1(pctFijo) });
  }

  // ---------- R13: separación entre controles de formulario ----------
  const controles = objetivos.filter((o) => /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(o.el.tagName)).slice(0, 300);
  const parejas = new Set();
  for (let i = 0; i < controles.length; i++) {
    for (let j = i + 1; j < controles.length; j++) {
      const a = controles[i], b = controles[j];
      if (!comparables(a, b)) continue;
      const sep = separacion(a.rect, b.rect);
      if (!sep || sep.hueco >= 8 || Math.min(sep.ladoA, sep.ladoB) >= 44) continue;
      const clave = selectorDe(a.el) + '|' + selectorDe(b.el);
      if (parejas.has(clave)) continue;
      parejas.add(clave);
      anotar('R13', 'aviso', a.el, `Separado ${r1(sep.hueco)} px de otro control (Material recomienda ≥ 8 dp entre objetivos).`, { otro: selectorDe(b.el), eje: sep.eje, hueco: r1(sep.hueco) });
    }
  }

  const recortados = Object.fromEntries(Object.entries(cuenta).filter(([, n]) => n > MAX).map(([k, n]) => [k, n]));
  const canvas = [...document.body.querySelectorAll('canvas')].filter(visible).map((c) => ({ selector: selectorDe(c), internoPx: c.width, pantallaPx: r1(c.getBoundingClientRect().width) }));

  const resultado = {
    herramienta: 'auditoria-movil',
    tipo: 'navegador',
    version: VERSION,
    url: location.href,
    titulo: document.title,
    viewport: { ancho: vw, alto: vh, dpr, orientacion: vw > vh ? 'apaisado' : 'vertical' },
    anchoDocumento: anchoDoc,
    scrollLateral,
    totales: cuenta,
    recortados,
    canvas,
    resumen,
    hallazgos,
  };
  // La huella va al final: si alguien copia el JSON a mano y se equivoca, informe.js lo detecta.
  resultado.control = fnv1a(JSON.stringify(resultado));
  return resultado;
}
