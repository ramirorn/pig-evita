// ===========================================
// Credentials: spaces around the email and the password
//
// A space typed or pasted before or after the password is not part of it. The
// login form trims both fields, and new passwords are trimmed too, so a stored
// password never starts or ends with a space (the backend does the same).
//
// Bundles the real source with esbuild, like check-session.mjs.
// Run with: npm run check:credentials
// ===========================================
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');
const SRC = path.join(RAIZ, 'src');
const SALIDA = path.join(RAIZ, 'node_modules', '.cache', 'check-credentials.mjs');

const problemas = [];
const verificaciones = [];
function comprobar(descripcion, condicion, detalle) {
  verificaciones.push(descripcion);
  if (!condicion) problemas.push(`${descripcion}${detalle ? ` — ${detalle}` : ''}`);
}

execSync(
  [
    'npx esbuild',
    `"${path.join(RAIZ, 'scripts', 'credentials.entry.ts')}"`,
    `"--outfile=${SALIDA}"`,
    '--bundle --format=esm --platform=node --log-level=error',
    `"--alias:@=${SRC}"`,
    '"--define:import.meta.env={\\"DEV\\":false}"',
  ].join(' '),
  { cwd: RAIZ, stdio: ['ignore', 'ignore', 'inherit'] },
);
const { loginSchema, createUserSchema, updateUserSchema, UserRole } = await import(pathToFileURL(SALIDA).href);

const CLAVE = 'Clave-Robusta-2026';
const EMAIL = 'delegado@juegosevita.gob.ar';

// Login
const conEspacios = loginSchema.safeParse({ email: ` ${EMAIL} `, password: `  ${CLAVE} ` });
comprobar('login: la contraseña con espacios alrededor es válida', conEspacios.success);
comprobar('login: la contraseña se envía sin los espacios de los bordes', conEspacios.data?.password === CLAVE, JSON.stringify(conEspacios.data?.password));
comprobar('login: el email se envía sin espacios (comportamiento previo)', conEspacios.data?.email === EMAIL);
const interna = loginSchema.safeParse({ email: EMAIL, password: 'mi clave larga' });
comprobar('login: un espacio en el medio de la contraseña se respeta', interna.data?.password === 'mi clave larga');
const soloEspacios = loginSchema.safeParse({ email: EMAIL, password: '            ' });
comprobar('login: una contraseña de sólo espacios no es válida', !soloEspacios.success);
const corta = loginSchema.safeParse({ email: EMAIL, password: '  1234567  ' });
comprobar('login: el mínimo de 8 se cuenta sin los espacios', !corta.success);
const previa = loginSchema.safeParse({ email: EMAIL, password: CLAVE });
comprobar('login: una contraseña sin espacios sigue igual (comportamiento previo)', previa.success && previa.data.password === CLAVE);

// New passwords
const usuario = { email: EMAIL, firstName: 'Ana', lastName: 'Pérez', role: UserRole.DELEGADO };
const alta = createUserSchema.safeParse({ ...usuario, password: ` ${CLAVE}  ` });
comprobar('alta de usuario: la contraseña nueva se guarda sin los espacios de los bordes', alta.success && alta.data.password === CLAVE);
const altaCorta = createUserSchema.safeParse({ ...usuario, password: '   12345678901   ' });
comprobar('alta de usuario: el mínimo de 12 se cuenta sin los espacios', !altaCorta.success);
const edicion = updateUserSchema.safeParse({ ...usuario, password: ` ${CLAVE} ` });
comprobar('edición: la contraseña nueva se guarda sin los espacios de los bordes', edicion.success && edicion.data.password === CLAVE);
const edicionVacia = updateUserSchema.safeParse({ ...usuario, password: '' });
comprobar('edición: vacía sigue significando "no cambiar" (comportamiento previo)', edicionVacia.success && !edicionVacia.data.password);

if (problemas.length) {
  console.error(`✗ check:credentials — ${problemas.length} de ${verificaciones.length} verificaciones fallaron:`);
  for (const p of problemas) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`✓ check:credentials — ${verificaciones.length} verificaciones`);
