// Huella de integridad de los resultados del navegador (FNV-1a de 32 bits sobre el JSON sin el campo «control»).
// auditoria-navegador.js calcula la misma huella con su propia copia de esta función (se pega sola en la página).
// Sirve para detectar un JSON copiado a mano con errores. No es una firma de seguridad.
'use strict';

function fnv1a(texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function calcularHuella(datos) {
  const { control, ...resto } = datos;
  return fnv1a(JSON.stringify(resto));
}

function comprobarHuella(datos) {
  return typeof datos.control === 'string' && datos.control === calcularHuella(datos);
}

module.exports = { fnv1a, calcularHuella, comprobarHuella };
