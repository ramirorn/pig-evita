// ===========================================
// Errores del backend → mensaje seguro para el usuario
// ===========================================
import { truncate } from './text';

// ===========================================
// Errores del backend → mensaje seguro para el usuario (T16 / hallazgo F13)
// ===========================================

/** Largo máximo del texto que termina en el toast. */
const MAX_ERROR_LENGTH = 200;

/** Separador entre varios errores de validación. */
const ERROR_SEPARATOR = ' · ';

/**
 * Status HTTP cuyos `message` se consideran escritos para el usuario final.
 *
 * El backend usa class-validator, y esos mensajes están redactados en español
 * pensando en quien completa el formulario ("El DNI debe tener 7 u 8 dígitos").
 * Esconderlos detrás de un fallback genérico empeoraría la UX en vez de
 * mejorarla, así que se dejan pasar:
 *
 * - `400` validación de DTO.
 * - `403` regla de negocio o permisos ("No podés aprobar tus propias
 *   inscripciones"): dice *qué* no se puede hacer, sin filtrar estructura.
 * - `404` "La competencia no existe": informativo y sin detalle interno.
 * - `409` conflicto de estado ("El participante ya está inscripto").
 * - `422` entidad no procesable.
 *
 * Se dejan **fuera** a propósito:
 * - `401`: lo maneja el interceptor de `client.ts` (renueva el token o saca al
 *   usuario). Mostrar acá "Unauthorized" encima de eso sólo confunde.
 * - `429`: el mensaje suele venir del rate limiter, no del dominio.
 * - `5xx`: es justamente el caso donde se filtran errores de Prisma/SQL.
 *
 * Los que quedan afuera no se silencian: se reemplazan por el `fallback` que
 * escribió quien llama, que es específico de la acción intentada.
 */
const SAFE_ERROR_STATUSES: ReadonlySet<number> = new Set([400, 401, 403, 404, 409, 413, 422, 429]);

/**
 * Patrones que delatan que el mensaje no fue escrito para un humano.
 *
 * El criterio es **asimétrico a propósito**: perder un mensaje útil cuesta un
 * toast genérico; filtrar el nombre de una tabla, una ruta del servidor o un
 * stack trace le regala a un atacante el mapa interno del sistema. Ante la
 * duda, fallback.
 */
const LEAK_PATTERNS: readonly RegExp[] = [
  // --- ORM / base de datos ---
  /prisma/i,
  /\bP\d{4}\b/, // códigos de error de Prisma (P2002, P2025, …)
  /sql/i, // cubre SQL, PostgreSQL, SQLSTATE, MySQL
  /\b(?:select|insert into|update .* set|delete from|drop|alter table)\b/i,
  /\b(?:constraint|violates|duplicate key|foreign key|unique key)\b/i,
  /\b(?:column|table|relation)\b/i, // nombres de esquema (en español serían "columna"/"tabla")
  // --- Excepciones y stack traces ---
  /Error:/,
  /\b\w*(?:Exception|TypeError|ReferenceError|SyntaxError)\b/,
  /\bat\s+(?:Object\.|Function\.|async\s|new\s|\/|[A-Z])/, // frames de stack
  /\n\s*at\s/,
  /Cannot read propert/i,
  // --- Infraestructura ---
  /\bE(?:CONNREFUSED|CONNRESET|NOTFOUND|TIMEDOUT|ADDRINUSE|HOSTUNREACH)\b/,
  /\blocalhost\b|\b\d{1,3}(?:\.\d{1,3}){3}\b/, // hosts y IPs internas
  // --- Rutas de archivos del servidor ---
  /[A-Za-z]:\\/, // rutas Windows del servidor (C:\Users\...)
  /\/(?:src|dist|node_modules|home|usr|var)\//,
  /\.(?:ts|js|tsx|jsx):\d+/, // archivo.ts:42
];

/** ¿El texto contiene algo que no debería ver un usuario final? */
function looksLikeLeak(text: string): boolean {
  return LEAK_PATTERNS.some((pattern) => pattern.test(text));
}

/** Cuerpo de la respuesta de error, si lo hay. */
function responseData(error: unknown): Record<string, unknown> | null {
  if (typeof error !== 'object' || error === null) return null;
  const response = (error as { response?: unknown }).response;
  if (typeof response !== 'object' || response === null) return null;
  const data = (response as { data?: unknown }).data;
  return typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null;
}

function textsOf(value: unknown): string[] {
  const list = Array.isArray(value) ? value : [value];
  return list
    .map((item) => {
      if (typeof item === 'string') return item;
      if (typeof item === 'object' && item !== null) {
        const message = (item as { message?: unknown }).message;
        return typeof message === 'string' ? message : '';
      }
      return '';
    })
    .map((text) => text.trim())
    .filter(Boolean);
}

/**
 * Mensajes que mandó el backend. Si trae `errors` por campo
 * (`[{ field, message }]`) se usan esos, que son más específicos que el
 * resumen de `message`; si no, `message` (string o array).
 */
function extractRawMessage(error: unknown): string[] | null {
  const data = responseData(error);
  if (!data) return null;
  const perField = textsOf(data.errors);
  if (perField.length > 0) return perField;
  const general = textsOf(data.message);
  return general.length > 0 ? general : null;
}

/**
 * Errores por campo del backend como `{ campo: mensaje }`, para formularios
 * que quieren marcar cada input. Vacío si la respuesta no los trae.
 */
export function getFieldErrors(error: unknown): Record<string, string> {
  const data = responseData(error);
  const errors = data?.errors;
  const result: Record<string, string> = {};
  if (!Array.isArray(errors)) return result;
  for (const item of errors) {
    if (typeof item !== 'object' || item === null) continue;
    const { field, message } = item as { field?: unknown; message?: unknown };
    if (typeof field === 'string' && field && typeof message === 'string' && !(field in result)) {
      if (!looksLikeLeak(message) && !looksEnglish(message)) result[field] = message;
    }
  }
  return result;
}

/** Palabras que sólo aparecen en textos en inglés (el sistema habla en castellano). */
const ENGLISH_WORDS =
  /\b(the|is|are|must|should|cannot|can't|not|invalid|failed|expected|required|already|exists|missing|unable|unauthorized|forbidden|network|timeout|bad request|internal server|too many|value|string|number|empty)\b/i;

/** ¿El texto está en inglés? Un mensaje así nunca se le muestra al usuario. */
function looksEnglish(text: string): boolean {
  return ENGLISH_WORDS.test(text);
}

/**
 * Lee el status HTTP del error, si lo tiene.
 *
 * Se exporta porque hay pantallas que no sólo muestran el error: tienen que
 * **actuar distinto según el status**. El formulario público de la encuesta es
 * el caso — un 429 pide esperar, un 400 pide recargar el cuestionario y la
 * ausencia de status (no hubo respuesta: no hay señal) pide encolar y
 * reintentar—, y con `getFriendlyError` solo no se puede distinguir.
 *
 * Devuelve `null` cuando el error no llegó a tener respuesta.
 */
export function getHttpStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null) return null;
  const response = (error as { response?: unknown }).response;
  if (typeof response !== 'object' || response === null) return null;
  const status = (response as { status?: unknown }).status;
  return typeof status === 'number' ? status : null;
}

/**
 * Arma el texto final a partir de los mensajes de validación.
 *
 * class-validator devuelve **varios** errores a la vez, y cortar el string
 * concatenado a 200 caracteres dejaría el último mensaje partido al medio
 * ("La contraseña debe tener al me…"), que es peor que no mostrarlo. Por eso se
 * agregan mensajes **completos** mientras entren en el límite y se avisa
 * cuántos quedaron afuera: el usuario corrige los que ve y, al reintentar, el
 * backend le devuelve los que faltan.
 */
function joinMessages(items: string[]): string {
  const shown: string[] = [];
  let length = 0;

  for (const item of items) {
    const cost = item.length + (shown.length > 0 ? ERROR_SEPARATOR.length : 0);
    if (shown.length > 0 && length + cost > MAX_ERROR_LENGTH) break;
    shown.push(item);
    length += cost;
  }

  // Un único mensaje larguísimo sí se trunca: no hay nada completo que mostrar.
  if (shown.length === 1) {
    const only = shown[0] ?? '';
    const suffix = items.length > 1 ? ` (y ${items.length - 1} más)` : '';
    // `truncate` agrega la elipsis *encima* del corte, así que se descuenta
    // para que el total nunca pase de MAX_ERROR_LENGTH.
    return truncate(only, MAX_ERROR_LENGTH - suffix.length - 1) + suffix;
  }

  if (shown.length === items.length) return shown.join(ERROR_SEPARATOR);

  // Quedaron mensajes afuera: hay que hacerle lugar al aviso "(y N más)" sin
  // pasarse del límite, así que se devuelven mensajes completos hasta que entre.
  while (shown.length > 1) {
    const text = `${shown.join(ERROR_SEPARATOR)} (y ${items.length - shown.length} más)`;
    if (text.length <= MAX_ERROR_LENGTH) return text;
    shown.pop();
  }

  // Caso extremo: ni siquiera el primer mensaje más el aviso entran enteros.
  const suffix = ` (y ${items.length - 1} más)`;
  return truncate(shown[0] ?? '', MAX_ERROR_LENGTH - suffix.length - 1) + suffix;
}

/** Texto específico para cada familia de error cuando el backend no aportó uno usable. */
const STATUS_COPY: Readonly<Record<number, string>> = {
  401: 'Tu sesión venció o no es válida. Iniciá sesión de nuevo.',
  403: 'No tenés permiso para realizar esta acción.',
  404: 'No encontramos lo que buscabas. Puede que ya no exista.',
  408: 'La solicitud tardó demasiado. Intentá de nuevo.',
  409: 'Esta acción choca con el estado actual de los datos. Actualizá la página e intentá de nuevo.',
  413: 'Lo que intentás enviar es demasiado grande. Probá con un archivo más liviano.',
  429: 'Hiciste demasiados intentos en poco tiempo. Esperá un momento e intentá de nuevo.',
};

const SERVER_COPY = 'Tuvimos un problema de nuestro lado. Intentá de nuevo en unos minutos.';
/**
 * Sin respuesta, el formulario sigue en pantalla con lo que la persona cargó:
 * decirlo evita que lo vuelva a escribir o que cierre la pestaña creyendo que
 * se perdió.
 */
const OFFLINE_COPY = 'No hay conexión a internet. Revisala y volvé a intentar; lo que cargaste sigue acá.';
const NETWORK_COPY =
  'No pudimos conectarnos con el servidor. Revisá tu conexión e intentá de nuevo; lo que cargaste sigue acá.';
const TIMEOUT_COPY =
  'La conexión tardó demasiado en responder. Intentá de nuevo en un momento; lo que cargaste sigue acá.';

/** Qué hacer, cuando el texto de quien llama sólo dice qué falló. */
const NEXT_STEP = 'Revisá los datos e intentá de nuevo. Si vuelve a pasar, avisale a la organización.';

/**
 * Verbos que ya le dicen a la persona qué hacer ("Probá de nuevo…"). El final
 * no usa `\b`: en JS es ASCII y no corta después de una vocal con tilde.
 */
const ACTION_WORDS =
  /(?<![\wáéíóúñ])(?:intent[aá]|revis[aá]|volv[eé]|esper[aá]|recarg[aá]|avis[aá]|prob[aá]|eleg[ií]|complet[aá]|correg[ií]|actualiz[aá]|sub[ií]|inici[aá])(?![\wáéíóúñ])/i;

/**
 * Completa el texto de respaldo de quien llama: "Error al actualizar el
 * equipo" pasa a "No se pudo actualizar el equipo. Revisá los datos…". Así el
 * mensaje dice qué pasó y qué hacer, como el del uploader de documentos.
 */
function withNextStep(fallback: string): string {
  const base = fallback.trim().replace(/^Error al /, 'No se pudo ');
  if (!base || ACTION_WORDS.test(base)) return base || NEXT_STEP;
  const sentence = /[.!?]$/.test(base) ? base : `${base}.`;
  return `${sentence} ${NEXT_STEP}`;
}

/** ¿El navegador sabe que no tiene red? (`navigator.onLine === false`). */
function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** Error de Axios sin respuesta: distingue timeout, cancelación y falta de red. */
function noResponseCopy(error: unknown, fallback: string): string {
  if (typeof error !== 'object' || error === null) return withNextStep(fallback);
  const { code, request } = error as { code?: unknown; request?: unknown };
  // Cancelado por la propia app (se desmontó la pantalla): no es un error de
  // la persona, así que se respeta el texto de quien llama.
  if (code === 'ERR_CANCELED') return fallback;
  if (isOffline()) return OFFLINE_COPY;
  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') return TIMEOUT_COPY;
  if (code === 'ERR_NETWORK' || request !== undefined) return NETWORK_COPY;
  return withNextStep(fallback);
}

/**
 * Convierte un error de Axios en un texto seguro, específico y en castellano
 * para mostrar en un toast.
 *
 * Reemplaza al patrón `toast.error(error?.response?.data?.message)`, que
 * mostraba tal cual lo que mandara el backend: si un 500 se escapaba con
 * "PrismaClientKnownRequestError: Unique constraint failed on the fields:
 * (dni)", el usuario —y cualquiera mirando la pantalla— se enteraba del
 * ORM, de la tabla y del nombre de la columna.
 *
 * - Sin respuesta: red caída o timeout, con su texto propio.
 * - 5xx: siempre un texto fijo; nunca el del backend.
 * - 4xx: el mensaje del backend (los errores por campo si los hay) sólo
 *   sobrevive si el status es de la whitelist, está en castellano y no tiene
 *   patrones de leak. Si no, el texto propio del status, o el `fallback` de
 *   quien llama para un 400/422.
 *
 * @param error    El error tal cual llega al `onError` / `catch`.
 * @param fallback Texto propio de la acción ("No se pudo crear el evento"). Si
 *                 no dice qué hacer, se le agrega el paso siguiente.
 */
export function getFriendlyError(error: unknown, fallback: string): string {
  const status = getHttpStatus(error);

  if (status === null) return noResponseCopy(error, fallback);

  if (status >= 500) return SERVER_COPY;

  const statusCopy = STATUS_COPY[status];
  if (!SAFE_ERROR_STATUSES.has(status)) return statusCopy ?? withNextStep(fallback);

  // Se descarta cada mensaje inseguro o en inglés por separado: un lote con
  // una sola frase técnica no tira abajo las que sí están bien escritas.
  const items = (extractRawMessage(error) ?? []).filter(
    (item) => !looksLikeLeak(item) && !looksEnglish(item),
  );
  if (items.length === 0) return statusCopy ?? withNextStep(fallback);

  const text = joinMessages(items);
  return text.trim() ? text : (statusCopy ?? withNextStep(fallback));
}
