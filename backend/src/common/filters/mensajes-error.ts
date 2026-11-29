// ===========================================
// Mensajes de error en castellano (sin filtrar internos)
// ===========================================
//
// Lo que sale en la respuesta HTTP tiene que (1) estar en castellano, (2) ser
// lo más específico posible y (3) no contar nada del sistema: ni stack, ni SQL,
// ni rutas de archivo, ni nombres de tablas o columnas, ni ids ajenos.
// ===========================================
import { HttpStatus } from '@nestjs/common';
import { ETIQUETAS_CAMPO, nombreCampo } from '../pipes/field-labels';
import {
  type ErrorDeCampo,
  pareceIngles,
  sinRepetidos,
  traducirMensajeValidacion,
} from '../pipes/mensajes-validacion';

/** Mensaje por defecto de cada status. */
export const MENSAJE_POR_STATUS: Readonly<Record<number, string>> = {
  400: 'La solicitud no es válida. Revisá los datos e intentá de nuevo.',
  401: 'Tu sesión venció o no es válida. Iniciá sesión de nuevo.',
  402: 'La operación requiere un pago previo.',
  403: 'No tenés permiso para realizar esta acción.',
  404: 'No se encontró lo que buscás.',
  405: 'Esa operación no está permitida para este recurso.',
  406: 'El formato solicitado no está disponible.',
  408: 'La solicitud tardó demasiado. Intentá de nuevo.',
  409: 'La operación entra en conflicto con el estado actual de los datos.',
  410: 'Lo que buscás ya no está disponible.',
  413: 'Lo que intentás enviar supera el tamaño máximo permitido.',
  415: 'El formato de lo que enviaste no es compatible.',
  422: 'No se pudo procesar la información enviada.',
  429: 'Hiciste demasiados intentos en poco tiempo. Esperá un momento e intentá de nuevo.',
  500: 'Error interno del servidor',
  501: 'Esa función todavía no está disponible.',
  502: 'El servicio no respondió correctamente. Intentá de nuevo en unos minutos.',
  503: 'El servicio no está disponible en este momento. Intentá de nuevo en unos minutos.',
  504: 'El servicio tardó demasiado en responder. Intentá de nuevo en unos minutos.',
};

export function mensajePorStatus(status: number): string {
  return (
    MENSAJE_POR_STATUS[status] ??
    (status >= 500
      ? MENSAJE_POR_STATUS[500]
      : 'No se pudo completar la operación. Revisá los datos e intentá de nuevo.')
  );
}

/** Textos que Nest/Multer/Express/Throttler arman en inglés. */
const TEXTOS_CONOCIDOS: ReadonlyArray<[RegExp, string]> = [
  [/^file too large/i, 'El archivo supera el tamaño máximo permitido.'],
  [
    /^unexpected field|^too many files/i,
    'Se envió un archivo que no se esperaba.',
  ],
  [
    /^(?:validation failed \(.*(?:uuid|UUID).*\)|.*uuid is expected.*)/i,
    'El identificador indicado no es válido.',
  ],
  [
    /^validation failed \(.*(?:numeric|integer|number).*\)/i,
    'Se esperaba un número y el valor enviado no lo es.',
  ],
  [
    /^validation failed \(.*(?:boolean).*\)/i,
    'Se esperaba un valor verdadero o falso.',
  ],
  [/^validation failed/i, 'Alguno de los datos enviados no es válido.'],
  [
    /^cannot (?:get|post|put|patch|delete|head|options) /i,
    'No se encontró lo que buscás.',
  ],
  [/^(?:throttlerexception: )?too many requests/i, MENSAJE_POR_STATUS[429]],
  [/^(?:unauthorized|unauthorised)/i, MENSAJE_POR_STATUS[401]],
  [/^forbidden/i, MENSAJE_POR_STATUS[403]],
  [/^not found/i, MENSAJE_POR_STATUS[404]],
  [/^bad request/i, MENSAJE_POR_STATUS[400]],
  [/^conflict/i, MENSAJE_POR_STATUS[409]],
  [/^payload too large|^request entity too large/i, MENSAJE_POR_STATUS[413]],
  [/^unprocessable/i, MENSAJE_POR_STATUS[422]],
  [/^internal server error/i, MENSAJE_POR_STATUS[500]],
  [/^service unavailable/i, MENSAJE_POR_STATUS[503]],
  [/^gateway timeout/i, MENSAJE_POR_STATUS[504]],
  [/^bad gateway/i, MENSAJE_POR_STATUS[502]],
  [/^method not allowed/i, MENSAJE_POR_STATUS[405]],
  [/^unsupported media type/i, MENSAJE_POR_STATUS[415]],
  [/^not acceptable/i, MENSAJE_POR_STATUS[406]],
  [/^request timeout/i, MENSAJE_POR_STATUS[408]],
];

/**
 * Patrones de texto técnico que nunca deben salir en una respuesta: rastros de
 * Prisma/SQL, stacks y rutas del servidor.
 */
const PATRONES_TECNICOS: readonly RegExp[] = [
  /prisma/i,
  /\bP\d{4}\b/,
  /\bsql(state)?\b/i,
  /\b(?:select|insert into|delete from|alter table|drop table)\b/i,
  /\b(?:constraint|violates|duplicate key)\b/i,
  /\n\s*at\s/,
  /\bat\s+(?:Object\.|Function\.|async\s|new\s|\/)/,
  /[A-Za-z]:\\/,
  /\/(?:src|dist|node_modules|home|usr|var)\//,
  /\.(?:ts|js):\d+/,
  /\b\w*(?:Exception|TypeError|ReferenceError|SyntaxError)\b/,
  /\bE(?:CONNREFUSED|CONNRESET|NOTFOUND|TIMEDOUT)\b/,
];

export function pareceTecnico(texto: string): boolean {
  return PATRONES_TECNICOS.some((p) => p.test(texto));
}

/**
 * Deja un mensaje suelto (de `HttpException`) listo para el usuario: en
 * castellano, sin texto técnico. Lo escrito a propósito en castellano pasa tal
 * cual; lo demás se reemplaza por el texto correspondiente al status.
 */
export function mensajeSeguro(mensaje: string, status: number): string {
  const limpio = mensaje.trim();
  if (!limpio) return mensajePorStatus(status);
  if (pareceTecnico(limpio)) return mensajePorStatus(status);
  for (const [patron, texto] of TEXTOS_CONOCIDOS) {
    if (patron.test(limpio)) return texto;
  }
  if (pareceIngles(limpio)) return mensajePorStatus(status);
  return limpio;
}

/**
 * Convierte la lista de mensajes de validación de un `BadRequestException`
 * (strings en inglés de class-validator, o ya objetos de nuestro pipe) en
 * errores por campo en castellano.
 */
export function erroresDeCampo(lista: readonly unknown[]): ErrorDeCampo[] {
  const salida: ErrorDeCampo[] = [];
  for (const item of lista) {
    if (typeof item === 'string') {
      if (pareceTecnico(item)) continue;
      const mensaje = traducirMensajeValidacion(item);
      const campo =
        /^(?:each value in |nested property |property )?([\w.]+) /i.exec(
          item,
        )?.[1] ?? '';
      salida.push({ field: pareceIngles(item) ? campo : '', message: mensaje });
    } else if (typeof item === 'object' && item !== null) {
      const e = item as { field?: unknown; message?: unknown };
      if (typeof e.message === 'string' && !pareceTecnico(e.message)) {
        salida.push({
          field: typeof e.field === 'string' ? e.field : '',
          message: traducirMensajeValidacion(
            e.message,
            typeof e.field === 'string' && e.field ? e.field : undefined,
          ),
        });
      }
    }
  }
  return sinRepetidos(salida);
}

// -------------------------------------------------
// Errores conocidos de Prisma
// -------------------------------------------------

export interface ErrorTraducido {
  status: number;
  message: string;
}

/** Fragmento de un nombre de índice/constraint → nombre de campo en castellano. */
function campoDesdeObjetivo(objetivo: unknown): string | null {
  const candidatos: string[] = Array.isArray(objetivo)
    ? objetivo.filter((x): x is string => typeof x === 'string')
    : typeof objetivo === 'string'
      ? [objetivo]
      : [];
  if (candidatos.length === 0) return null;

  const porMinuscula = new Map(
    Object.keys(ETIQUETAS_CAMPO).map((k) => [k.toLowerCase(), k] as const),
  );
  const encontrados: string[] = [];
  for (const candidato of candidatos) {
    // Nombre de campo (`dni`) o de índice (`participants_dni_key`): del índice
    // se descartan la tabla (primer tramo) y el sufijo (`key`, `idx`).
    let tramos = candidato.split('_');
    if (tramos.length > 1) {
      if (/^(key|idx|index|unique|uq)$/i.test(tramos[tramos.length - 1])) {
        tramos = tramos.slice(0, -1);
      }
      if (tramos.length > 1) tramos = tramos.slice(1);
    }
    for (const tramo of tramos) {
      const clave = porMinuscula.get(tramo.toLowerCase());
      if (clave) encontrados.push(nombreCampo(clave));
    }
  }
  const unicos = [...new Set(encontrados)];
  return unicos.length > 0 ? unicos.join(' y ') : null;
}

/** Busca la lista de campos de un P2002 en las formas que usa Prisma 6/7. */
function objetivoDeUnicidad(meta: unknown): unknown {
  if (typeof meta !== 'object' || meta === null) return null;
  const m = meta as Record<string, unknown>;
  if (m.target) return m.target;
  const adaptador = m.driverAdapterError as
    | { cause?: { constraint?: { fields?: unknown; index?: unknown } } }
    | undefined;
  return (
    adaptador?.cause?.constraint?.fields ??
    adaptador?.cause?.constraint?.index ??
    null
  );
}

export function esErrorConocidoDePrisma(
  e: unknown,
): e is Error & { code: string; meta?: unknown } {
  return (
    e instanceof Error &&
    e.name === 'PrismaClientKnownRequestError' &&
    typeof (e as Error & { code?: unknown }).code === 'string'
  );
}

/**
 * Traduce un error conocido de Prisma a un status y un mensaje en castellano
 * sin datos internos. Devuelve `null` si el código no tiene traducción (queda
 * como 500 genérico).
 */
export function traducirErrorDePrisma(
  e: Error & { code: string; meta?: unknown },
): ErrorTraducido | null {
  switch (e.code) {
    case 'P2002': {
      const campo = campoDesdeObjetivo(objetivoDeUnicidad(e.meta));
      return {
        status: HttpStatus.CONFLICT,
        message: campo
          ? `Ya existe un registro con ese ${campo}.`
          : 'Ya existe un registro con esos datos.',
      };
    }
    case 'P2003':
      return {
        status: HttpStatus.CONFLICT,
        message: 'El elemento relacionado no existe o todavía está en uso.',
      };
    case 'P2014':
      return {
        status: HttpStatus.CONFLICT,
        message: 'La operación rompería una relación con otros datos.',
      };
    case 'P2025':
    case 'P2015':
    case 'P2018':
      return {
        status: HttpStatus.NOT_FOUND,
        message: 'No se encontró el elemento.',
      };
    case 'P2000':
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'Alguno de los valores enviados es demasiado largo.',
      };
    case 'P2011':
    case 'P2012':
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'Falta un dato obligatorio.',
      };
    case 'P2005':
    case 'P2006':
    case 'P2007':
    case 'P2020':
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'Alguno de los valores enviados no es válido.',
      };
    case 'P2034':
      return {
        status: HttpStatus.CONFLICT,
        message:
          'Otra persona modificó los mismos datos al mismo tiempo. Intentá de nuevo.',
      };
    default:
      return null;
  }
}
