// ===========================================
// Error messages shown to the user (getFriendlyError)
//
// Pins what a non-expert reads when something fails:
//   1. No internet and "server error" are different messages, and the offline
//      one says the typed data is still there.
//   2. A generic fallback ("Error al actualizar el equipo") always ends with
//      what to do next.
//   3. Previous behaviour: backend Spanish messages still pass, leaks and
//      English never do, 5xx never shows backend text.
//
// Bundles the real source with esbuild, like check-roster.mjs.
// Run with: npm run check:errors
// ===========================================
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');
const SRC = path.join(RAIZ, 'src');
const SALIDA = path.join(RAIZ, 'node_modules', '.cache', 'check-errors.mjs');

const problemas = [];
const verificaciones = [];
function comprobar(descripcion, condicion, detalle) {
  verificaciones.push(descripcion);
  if (!condicion) problemas.push(`${descripcion}${detalle ? ` — ${detalle}` : ''}`);
}

function conectado(online) {
  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine: online },
    configurable: true,
    writable: true,
  });
}

execSync(
  [
    'npx esbuild',
    `"${path.join(RAIZ, 'scripts', 'errors.entry.ts')}"`,
    `"--outfile=${SALIDA}"`,
    '--bundle --format=esm --platform=node --log-level=error',
    `"--alias:@=${SRC}"`,
    '"--define:import.meta.env={\\"DEV\\":false}"',
  ].join(' '),
  { cwd: RAIZ, stdio: ['ignore', 'ignore', 'inherit'] },
);
const { getFriendlyError } = await import(pathToFileURL(SALIDA).href);

const sinRed = { code: 'ERR_NETWORK', request: {} };
const respuesta = (status, data) => ({ response: { status, data } });
const FALLBACK = 'Error al actualizar el equipo';

// 1. Offline vs server error
conectado(false);
const offline = getFriendlyError(sinRed, FALLBACK);
comprobar(
  'sin internet: mensaje propio que dice que lo cargado sigue',
  offline === 'No hay conexión a internet. Revisala y volvé a intentar; lo que cargaste sigue acá.',
  offline,
);
conectado(true);
const servidorInalcanzable = getFriendlyError(sinRed, FALLBACK);
comprobar(
  'con internet pero sin respuesta: habla del servidor y de lo cargado',
  /servidor/.test(servidorInalcanzable) && /lo que cargaste sigue acá/.test(servidorInalcanzable),
  servidorInalcanzable,
);
const timeout = getFriendlyError({ code: 'ECONNABORTED', request: {} }, FALLBACK);
comprobar('timeout: dice que lo cargado sigue', /lo que cargaste sigue acá/.test(timeout), timeout);
const servidor = getFriendlyError(respuesta(500, { message: 'boom' }), FALLBACK);
comprobar('un 500 no se confunde con falta de internet', servidor !== offline && !/internet/.test(servidor), servidor);
comprobar('un 500 nunca muestra el texto del backend', !/boom/.test(servidor), servidor);

// 2. Fallback with next step
const generico = getFriendlyError(respuesta(400, {}), FALLBACK);
comprobar(
  'fallback genérico: dice qué pasó en castellano llano',
  generico.startsWith('No se pudo actualizar el equipo.'),
  generico,
);
comprobar(
  'fallback genérico: dice qué hacer',
  /Revisá los datos e intentá de nuevo/.test(generico),
  generico,
);
const conAccion = getFriendlyError(respuesta(400, {}), 'No pudimos mandar tus respuestas. Probá de nuevo en un rato.');
comprobar(
  'fallback que ya dice qué hacer: no se le agrega otra instrucción',
  conAccion === 'No pudimos mandar tus respuestas. Probá de nuevo en un rato.',
  conAccion,
);
const raro = getFriendlyError(respuesta(418, {}), 'No se pudo crear la campaña');
comprobar('status sin texto propio: también dice qué hacer', /intentá de nuevo/i.test(raro), raro);

// 3. Previous behaviour
const porCampo = getFriendlyError(
  respuesta(400, { message: 'Hay 2 datos para corregir.', errors: [
    { field: 'dni', message: 'El DNI debe tener 7 u 8 dígitos' },
    { field: 'name', message: 'El nombre es obligatorio' },
  ] }),
  FALLBACK,
);
comprobar('400 con errores por campo: se muestran', porCampo === 'El DNI debe tener 7 u 8 dígitos · El nombre es obligatorio', porCampo);
const conflicto = getFriendlyError(respuesta(409, { message: 'El participante ya está inscripto' }), FALLBACK);
comprobar('409 en castellano: pasa tal cual', conflicto === 'El participante ya está inscripto', conflicto);
const ingles = getFriendlyError(respuesta(400, { message: 'firstName must be a string' }), FALLBACK);
comprobar('mensaje en inglés: nunca llega al usuario', !/must|string/.test(ingles), ingles);
const fuga = getFriendlyError(respuesta(400, { message: 'PrismaClientKnownRequestError P2002' }), FALLBACK);
comprobar('mensaje con datos internos: nunca llega al usuario', !/Prisma|P2002/.test(fuga), fuga);
const permiso = getFriendlyError(respuesta(403, {}), FALLBACK);
comprobar('403 sin mensaje: texto propio de permisos', /permiso/.test(permiso), permiso);

for (const v of verificaciones) console.log(`  ${problemas.some((p) => p.startsWith(v)) ? '✗' : '✓'} ${v}`);
if (problemas.length > 0) {
  console.error(`\n${problemas.length} problema(s):\n- ${problemas.join('\n- ')}`);
  process.exit(1);
}
console.log(`\ncheck:errors OK (${verificaciones.length} verificaciones)`);
