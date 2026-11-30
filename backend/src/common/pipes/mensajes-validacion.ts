// ===========================================
// Mensajes de validación en castellano
// ===========================================
//
// class-validator redacta sus mensajes por defecto en inglés
// ("startDate must be a valid ISO 8601 date string"). Este módulo los reescribe
// de forma genérica —sin tocar ningún DTO— a partir del texto estándar de cada
// restricción, usando el nombre del campo en castellano (`field-labels.ts`).
//
// Un mensaje que un DTO ya escribió en castellano a propósito
// ("El DNI debe tener 7 u 8 dígitos") no coincide con ningún patrón y pasa
// intacto. Uno en inglés que no reconocemos cae en un texto genérico: nunca se
// muestra tal cual.
// ===========================================
import {
  ETIQUETAS_CAMPO,
  nombreCampo,
  propiedadFinal,
  propiedadSegura,
  sujetoCampo,
} from './field-labels';

export interface ErrorDeCampo {
  field: string;
  message: string;
}

function esPlural(camino: string): boolean {
  const art = ETIQUETAS_CAMPO[propiedadFinal(camino)]?.[0];
  return art === 'los' || art === 'las';
}

/** Cada regla: patrón sobre el mensaje por defecto + redacción en castellano. */
interface Regla {
  patron: RegExp;
  armar: (
    s: string,
    pl: boolean,
    m: RegExpMatchArray,
    camino: string,
  ) => string;
}

const debe = (pl: boolean) => (pl ? 'deben' : 'debe');
const puede = (pl: boolean) => (pl ? 'pueden' : 'puede');
const tiene = (pl: boolean) => (pl ? 'tienen' : 'tiene');

const REGLAS: readonly Regla[] = [
  {
    patron: /should not exist/i,
    armar: (_s, _pl, _m, camino) =>
      `La propiedad «${propiedadSegura(propiedadFinal(camino))}» no está permitida.`,
  },
  {
    patron:
      /should not be empty|must be defined|should not be null or undefined/i,
    armar: (_s, _pl, _m, camino) =>
      `El campo «${nombreCampo(camino)}» es obligatorio.`,
  },
  {
    patron:
      /must be longer than or equal to (\d+) and shorter than or equal to (\d+) characters/i,
    armar: (s, pl, m) =>
      `${s} ${debe(pl)} tener entre ${m[1]} y ${m[2]} caracteres.`,
  },
  {
    patron: /must be longer than or equal to (\d+) characters/i,
    armar: (s, pl, m) => `${s} ${debe(pl)} tener al menos ${m[1]} caracteres.`,
  },
  {
    patron: /must be shorter than or equal to (\d+) characters/i,
    armar: (s, pl, m) => `${s} no ${puede(pl)} superar los ${m[1]} caracteres.`,
  },
  {
    patron: /must not be less than (-?[\d.]+)/i,
    armar: (s, pl, m) => `${s} ${debe(pl)} ser como mínimo ${m[1]}.`,
  },
  {
    patron: /must not be greater than (-?[\d.]+)/i,
    armar: (s, pl, m) => `${s} no ${puede(pl)} ser mayor que ${m[1]}.`,
  },
  {
    patron: /must be a positive number/i,
    armar: (s, pl) => `${s} ${debe(pl)} ser un número positivo.`,
  },
  {
    patron: /must be a negative number/i,
    armar: (s, pl) => `${s} ${debe(pl)} ser un número negativo.`,
  },
  {
    patron: /must be an integer number/i,
    armar: (s, pl) => `${s} ${debe(pl)} ser un número entero.`,
  },
  {
    patron: /must be a number string/i,
    armar: (s, pl) => `${s} ${debe(pl)} contener sólo números.`,
  },
  {
    patron: /must be a number conforming|must be a number/i,
    armar: (s, pl) => `${s} ${debe(pl)} ser un número.`,
  },
  {
    patron: /must be a boolean/i,
    armar: (s, pl) => `${s} ${debe(pl)} ser verdadero o falso.`,
  },
  {
    patron:
      /must be a valid ISO 8601 date string|must be a Date instance|must be a date|must be a valid date/i,
    armar: (s, pl) => `${s} ${debe(pl)} ser una fecha válida.`,
  },
  {
    patron: /minimal allowed date/i,
    armar: (s) => `${s} es anterior a la fecha mínima permitida.`,
  },
  {
    patron: /maximal allowed date/i,
    armar: (s) => `${s} es posterior a la fecha máxima permitida.`,
  },
  {
    patron: /must be an email/i,
    armar: (s, pl) => `${s} ${debe(pl)} ser un correo electrónico válido.`,
  },
  {
    patron: /must be a UUID|must be a uuid/i,
    armar: (s, pl) => `${s} ${tiene(pl)} un identificador que no es válido.`,
  },
  {
    patron: /must be a URL|must be an URL/i,
    armar: (s, pl) => `${s} ${debe(pl)} ser una dirección web válida.`,
  },
  {
    patron: /must be a latitude/i,
    armar: (s, pl) => `${s} ${debe(pl)} ser una latitud válida.`,
  },
  {
    patron: /must be a longitude/i,
    armar: (s, pl) => `${s} ${debe(pl)} ser una longitud válida.`,
  },
  {
    patron: /must be a valid phone number/i,
    armar: (s, pl) => `${s} ${debe(pl)} ser un teléfono válido.`,
  },
  {
    // Sin listar los valores: son códigos internos (ROUND_ROBIN, BIRTH_YEAR)
    // que no le dicen nada a quien completa el formulario, que siempre elige
    // de una lista.
    patron: /must be one of the following values/i,
    armar: (s, pl) =>
      `${s} no ${pl ? 'son opciones válidas' : 'es una opción válida'}. Elegí una de la lista.`,
  },
  {
    patron: /must not be one of the following values/i,
    armar: (s, pl) => `${s} ${tiene(pl)} un valor que no está permitido.`,
  },
  {
    patron: /must match .* regular expression/i,
    armar: (s, pl) => `${s} no ${tiene(pl)} un formato válido.`,
  },
  {
    patron: /must contain at least (\d+) elements/i,
    armar: (s, pl, m) => `${s} ${debe(pl)} incluir al menos ${m[1]} elementos.`,
  },
  {
    patron: /must contain no more than (\d+) elements/i,
    armar: (s, pl, m) => `${s} no ${puede(pl)} tener más de ${m[1]} elementos.`,
  },
  {
    patron: /elements must be unique/i,
    armar: (s, pl) => `${s} no ${puede(pl)} tener elementos repetidos.`,
  },
  {
    patron: /must be an array/i,
    armar: (s, pl) => `${s} ${debe(pl)} ser una lista.`,
  },
  {
    patron: /must be an object|must be either object or array/i,
    armar: (s, pl) => `${s} ${tiene(pl)} un formato que no es válido.`,
  },
  {
    patron: /must be a string/i,
    armar: (s, pl) => `${s} ${debe(pl)} ser un texto.`,
  },
  {
    patron: /must be a (valid )?json/i,
    armar: (s, pl) => `${s} ${tiene(pl)} un formato que no es válido.`,
  },
];

/** Palabras que sólo aparecen en mensajes en inglés (los DTO escriben en castellano). */
const PALABRAS_INGLES =
  /\b(the|is|are|must|should|cannot|can't|not|invalid|failed|expected|required|already|exists|missing|unable|value|values|string|number|empty|allowed|exceeds?|too)\b/i;

/** ¿El texto parece estar en inglés? */
export function pareceIngles(texto: string): boolean {
  return PALABRAS_INGLES.test(texto);
}

/**
 * Saca la propiedad del comienzo de un mensaje por defecto de class-validator
 * ("startDate must be…", "each value in tags must be…", "property x should…").
 */
function extraerPropiedad(mensaje: string): { prop: string; cada: boolean } {
  const cada = /^each value in /i.test(mensaje);
  const sinPrefijo = mensaje
    .replace(/^each value in /i, '')
    .replace(/^nested property /i, '')
    .replace(/^property /i, '');
  const prop = sinPrefijo.split(/\s+/)[0] ?? '';
  return { prop, cada };
}

/**
 * Traduce un mensaje de validación.
 *
 * @param mensaje Texto original (por defecto de class-validator o escrito por un DTO).
 * @param camino  Camino completo del campo (`items.0.startDate`); si falta, se
 *                deduce del comienzo del mensaje.
 */
export function traducirMensajeValidacion(
  mensaje: string,
  camino?: string,
): string {
  const extraido = extraerPropiedad(mensaje);
  const ruta = camino ?? extraido.prop;
  const cada = extraido.cada;
  const s = sujetoCampo(ruta, cada);
  const pl = !cada && esPlural(ruta);

  for (const regla of REGLAS) {
    const m = mensaje.match(regla.patron);
    if (m) return regla.armar(s, pl, m, ruta);
  }

  // Escrito a propósito en castellano por el DTO: se respeta.
  if (!pareceIngles(mensaje)) return mensaje;

  return `${s} no ${pl ? 'son válidos' : 'es válido'}.`;
}

/** Texto de resumen para el `message` de una respuesta con varios errores. */
export function resumenDeErrores(errores: readonly ErrorDeCampo[]): string {
  if (errores.length === 1) return errores[0].message;
  return `Hay ${errores.length} datos para corregir.`;
}

/** Quita duplicados exactos (mismo campo y mismo mensaje). */
export function sinRepetidos(errores: ErrorDeCampo[]): ErrorDeCampo[] {
  const vistos = new Set<string>();
  return errores.filter((e) => {
    const clave = `${e.field}|${e.message}`;
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}
