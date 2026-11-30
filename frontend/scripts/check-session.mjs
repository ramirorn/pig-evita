// ===========================================
// Session end: reason and way back
//
// When the session ends on its own, the login page must say why and, after
// logging in again, bring the person back to the screen they were on (an admin
// in the middle of loading data should not have to find it again).
//
// Bundles the real source with esbuild, like check-roster.mjs.
// Run with: npm run check:session
// ===========================================
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');
const SRC = path.join(RAIZ, 'src');
const SALIDA = path.join(RAIZ, 'node_modules', '.cache', 'check-session.mjs');

const problemas = [];
const verificaciones = [];
function comprobar(descripcion, condicion, detalle) {
  verificaciones.push(descripcion);
  if (!condicion) problemas.push(`${descripcion}${detalle ? ` — ${detalle}` : ''}`);
}

const datos = new Map();
let rompe = false;
globalThis.sessionStorage = {
  getItem: (k) => { if (rompe) throw new Error('denegado'); return datos.has(k) ? datos.get(k) : null; },
  setItem: (k, v) => { if (rompe) throw new Error('denegado'); datos.set(k, String(v)); },
  removeItem: (k) => { if (rompe) throw new Error('denegado'); datos.delete(k); },
};
function estarEn(pathname) {
  globalThis.window = { location: { pathname } };
}

execSync(
  [
    'npx esbuild',
    `"${path.join(RAIZ, 'scripts', 'session.entry.ts')}"`,
    `"--outfile=${SALIDA}"`,
    '--bundle --format=esm --platform=node --log-level=error',
    `"--alias:@=${SRC}"`,
    '"--define:import.meta.env={\\"DEV\\":false}"',
  ].join(' '),
  { cwd: RAIZ, stdio: ['ignore', 'ignore', 'inherit'] },
);
const s = await import(pathToFileURL(SALIDA).href);

// Reason (previous behaviour)
estarEn('/admin/inscripciones/nueva');
s.recordSessionEnd('expired');
comprobar('guarda el motivo', s.peekSessionEnd() === 'expired', s.peekSessionEnd());
comprobar(
  'el aviso de vencida dice qué hacer y que vuelve a la pantalla',
  /Iniciá sesión de nuevo/.test(s.SESSION_END_MESSAGES.expired) &&
    /donde estabas/.test(s.SESSION_END_MESSAGES.expired),
  s.SESSION_END_MESSAGES.expired,
);

// Way back
comprobar(
  'guarda la pantalla del panel donde estaba',
  s.peekSessionReturnPath() === '/admin/inscripciones/nueva',
  s.peekSessionReturnPath(),
);
comprobar(
  'tras volver a entrar, vuelve a esa pantalla si el rol la puede ver',
  s.destinoPostLogin(s.UserRole.SUPER_ADMIN, s.peekSessionReturnPath()) === '/admin/inscripciones/nueva',
  s.destinoPostLogin(s.UserRole.SUPER_ADMIN, s.peekSessionReturnPath()),
);
s.clearSessionEnd();
comprobar('al borrar el aviso se borra también la pantalla', s.peekSessionReturnPath() === null);

estarEn('/admin/login');
s.recordSessionEnd('expired');
comprobar('no guarda el propio login como destino', s.peekSessionReturnPath() === null, s.peekSessionReturnPath());
s.clearSessionEnd();

estarEn('/sedes');
s.recordSessionEnd('network');
comprobar('fuera del panel no guarda destino', s.peekSessionReturnPath() === null, s.peekSessionReturnPath());
comprobar('pero sí el motivo', s.peekSessionEnd() === 'network');
s.clearSessionEnd();

datos.set('evita_motivo_fin_sesion', JSON.stringify({ reason: 'expired', at: Date.now(), from: '//evil.example/admin' }));
comprobar('un destino manipulado a otro sitio se descarta', s.peekSessionReturnPath() === null, s.peekSessionReturnPath());
datos.set('evita_motivo_fin_sesion', JSON.stringify({ reason: 'expired', at: Date.now() - 11 * 60 * 1000, from: '/admin/sedes' }));
comprobar('pasados 10 minutos ya no vuelve a la pantalla', s.peekSessionReturnPath() === null);

rompe = true;
estarEn('/admin/sedes');
let tiro = false;
try { s.recordSessionEnd('expired'); s.peekSessionReturnPath(); } catch { tiro = true; }
comprobar('sin sessionStorage no se rompe', !tiro);

for (const v of verificaciones) console.log(`  ${problemas.some((p) => p.startsWith(v)) ? '✗' : '✓'} ${v}`);
if (problemas.length > 0) {
  console.error(`\n${problemas.length} problema(s):\n- ${problemas.join('\n- ')}`);
  process.exit(1);
}
console.log(`\ncheck:session OK (${verificaciones.length} verificaciones)`);
