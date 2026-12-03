#!/usr/bin/env node
// ===========================================
// Juegos Evita — herramientas para el stack Docker local ("pgd-evita")
// ===========================================
// Se corre desde backend/ con npm (ver package.json):
//
//   npm run setup               PC nueva: crea .env (si no existe), construye y
//                               levanta todo, y deja los datos de prueba.
//   npm run setup -- --fresh    Empieza de cero: borra los volúmenes (base,
//                               Redis, MinIO) y crea un .env nuevo.
//   npm run admin:credenciales  Muestra usuario y contraseña del panel y
//                               comprueba que el login ande.
//   npm run admin:sync          Alinea la contraseña del admin con el .env
//                               (y le quita el bloqueo por intentos fallidos).
//   npm run db:demo             Recarga los datos de prueba (idempotente).
//   npm run db:demo:reset       Vacía la base y la recarga desde cero.
//                               `npm run db:demo:reset -- --yes` no pregunta.
//   npm run db:demo:coloquio    Semilla del coloquio final: BORRA base y archivos
//                               y carga todo de nuevo con más datos.
//   npm run db:studio:docker    Prisma Studio contra la base de Docker.
//
// Sin dependencias: sólo módulos de Node, para que `npm run setup` funcione en
// un clon recién bajado, antes de cualquier `npm install`. Llama al CLI de
// Docker con argumentos (sin shell), así anda igual en Windows, Linux y macOS.
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const BACKEND_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT_DIR = resolve(BACKEND_DIR, '..');
const ENV_FILE = join(ROOT_DIR, '.env');
const ENV_EXAMPLE = join(ROOT_DIR, '.env.example');

const DB_USER = 'evita_user';
const DB_NAME = 'juegos_evita';
const DEFAULT_ADMIN_EMAIL = 'admin@juegosevita.gob.ar';
const SEED_JS = 'dist/prisma/seed.js';
const COLOQUIO_JS = 'dist/prisma/seed-demo-coloquio.js';
const SYNC_ADMIN_JS = 'dist/prisma/sync-admin.js';
// Volumen de Postgres del stack (proyecto `pgd-evita` de docker-compose.yml).
const POSTGRES_VOLUME = 'pgd-evita_postgres_data';

// --------------------------------------------------------------- salida ----
const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, s) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = (s) => paint('1', s);
const step = (s) => console.log(`\n${paint('36', '==>')} ${bold(s)}`);
const info = (s) => console.log(`    ${s}`);
const warn = (s) => console.log(`${paint('33', '[!]')} ${s}`);

class Fatal extends Error {}
const fail = (msg) => {
  throw new Fatal(msg);
};

// ------------------------------------------------------- procesos/docker ----
/**
 * Corre un comando y devuelve { status, stdout, stderr }.
 * `capture: false` muestra la salida en vivo (stdio heredado).
 */
function run(cmd, args, { capture = true, cwd = ROOT_DIR } = {}) {
  const r = spawnSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error) {
    if (r.error.code === 'ENOENT') {
      fail(
        `No se encontró "${cmd}". Instalá Docker Desktop (Windows/macOS) o ` +
          'Docker Engine con el plugin compose (Linux).',
      );
    }
    throw r.error;
  }
  return {
    status: r.status ?? 1,
    stdout: r.stdout ?? '',
    stderr: r.stderr ?? '',
  };
}

// cwd = raíz del repo: compose toma docker-compose.yml (y un
// docker-compose.override.yml si existe) y el .env de la raíz.
const compose = (args, opts) => run('docker', ['compose', ...args], opts);

function composeOrFail(args, what, opts = {}) {
  const r = compose(args, { capture: false, ...opts });
  if (r.status !== 0) fail(`Falló: ${what} (docker compose ${args.join(' ')})`);
}

function assertDocker() {
  const r = run('docker', ['info', '--format', '{{.ServerVersion}}']);
  if (r.status !== 0) {
    fail(
      'Docker no está andando. Abrí Docker Desktop (o iniciá el servicio ' +
        '`docker`), esperá a que diga "running" y volvé a correr el comando.',
    );
  }
  const c = run('docker', ['compose', 'version', '--short']);
  if (c.status !== 0) {
    fail('Falta Docker Compose v2 (`docker compose`). Actualizá Docker.');
  }
}

function stackUp({ build = false, services = [] } = {}) {
  const args = ['up', '-d', '--wait', '--wait-timeout', '600'];
  if (build) args.push('--build');
  const r = compose([...args, ...services], { capture: false });
  if (r.status !== 0) {
    warn('El stack no quedó sano. Estado de los contenedores:');
    compose(['ps', '-a'], { capture: false });
    warn('Últimas líneas del backend:');
    compose(['logs', '--tail', '40', 'backend'], { capture: false });
    fail('No se pudo levantar el stack (ver arriba).');
  }
}

/** Puerto publicado en la PC para un servicio (o null). */
function publishedPort(service, port) {
  const r = compose(['port', service, String(port)]);
  const line = r.stdout.trim().split(/\r?\n/)[0] ?? '';
  const m = line.match(/:(\d+)$/);
  return r.status === 0 && m ? m[1] : null;
}

function psql(sql) {
  const r = compose([
    'exec',
    '-T',
    'postgres',
    'psql',
    '-U',
    DB_USER,
    '-d',
    DB_NAME,
    '-v',
    'ON_ERROR_STOP=1',
    '-At',
    '-F',
    '\t',
    '-c',
    sql,
  ]);
  if (r.status !== 0) fail(`Error de Postgres:\n${r.stderr.trim()}`);
  return r.stdout.trim();
}

// --------------------------------------------------------------- .env ------
function parseEnv(text) {
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    } else {
      v = v.replace(/\s+#.*$/, '');
    }
    out[m[1]] = v;
  }
  return out;
}

function readRootEnv() {
  if (!existsSync(ENV_FILE)) {
    fail(
      `No existe ${ENV_FILE}.\n    Para una PC nueva corré \`npm run setup\` ` +
        '(lo crea con secretos al azar).',
    );
  }
  const env = parseEnv(readFileSync(ENV_FILE, 'utf8'));
  const required = [
    'DB_PASSWORD',
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    'MINIO_ACCESS_KEY',
    'MINIO_SECRET_KEY',
    'SEED_ADMIN_PASSWORD',
  ];
  const bad = required.filter((k) => !env[k] || env[k].includes('<GENERAR'));
  if (bad.length) {
    fail(`Faltan valores en ${ENV_FILE}: ${bad.join(', ')}`);
  }
  return env;
}

// Espejo de backend/src/common/security/forbidden-secrets.ts: el backend no
// arranca si un secreto contiene alguno de estos fragmentos.
const FORBIDDEN_SUBSTRINGS = [
  'change-me',
  'changeme',
  'cambiame',
  'minioadmin',
  'admin123',
  'password',
  'contrasena',
  'secret',
  'qwerty',
  '123456',
  'default',
  'ejemplo',
  'example',
];

function randomSecret(bytes, prefix = '') {
  for (;;) {
    const value = prefix + randomBytes(bytes).toString('base64url');
    const lower = value.toLowerCase();
    if (!FORBIDDEN_SUBSTRINGS.some((f) => lower.includes(f))) return value;
  }
}

/** Crea .env desde .env.example con secretos nuevos. Nunca pisa uno existente. */
function createRootEnv() {
  const values = {
    DB_PASSWORD: randomSecret(24),
    JWT_ACCESS_SECRET: randomSecret(64),
    JWT_REFRESH_SECRET: randomSecret(64),
    MINIO_ACCESS_KEY: randomSecret(9, 'evita-'),
    MINIO_SECRET_KEY: randomSecret(32),
    SEED_ADMIN_EMAIL: DEFAULT_ADMIN_EMAIL,
    SEED_ADMIN_PASSWORD: randomSecret(12),
    SEED_ON_START: 'true',
  };
  const template = existsSync(ENV_EXAMPLE)
    ? readFileSync(ENV_EXAMPLE, 'utf8')
    : '';
  const pending = new Set(Object.keys(values));
  const lines = template.split(/\r?\n/).map((line) => {
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=/);
    if (m && pending.has(m[1])) {
      pending.delete(m[1]);
      return `${m[1]}=${values[m[1]]}`;
    }
    return line;
  });
  for (const k of pending) lines.push(`${k}=${values[k]}`);
  // `wx`: falla si el archivo apareció entre medio; jamás se sobrescribe.
  writeFileSync(ENV_FILE, lines.join('\n').replace(/\n*$/, '\n'), {
    flag: 'wx',
    mode: 0o600,
  });
  return values;
}

/** ¿Ya existe la base de un arranque anterior? */
function postgresVolumeExists() {
  return run('docker', ['volume', 'inspect', POSTGRES_VOLUME]).status === 0;
}

const sha256 = (s) => createHash('sha256').update(s).digest('hex');

/**
 * ¿La base acepta la SEED_ADMIN_PASSWORD que recibió el contenedor? Compara
 * contra el hash guardado (sync-admin --check), sin pasar por /auth/login: así
 * comprobar no gasta intentos del límite por IP ni del bloqueo por cuenta.
 * Devuelve true/false, o null si el backend no está corriendo.
 */
function adminPasswordAccepted() {
  const r = compose([
    'exec',
    '-T',
    'backend',
    'node',
    SYNC_ADMIN_JS,
    '--check',
  ]);
  if (r.status === 0) return true;
  if (r.status === 3) return false;
  return null;
}

/** Borra los contadores del límite de pedidos (throttle:*) del Redis local. */
function clearRateLimits() {
  const script =
    'n=0; for k in $(redis-cli --scan --pattern "throttle:*"); do ' +
    'redis-cli DEL "$k" >/dev/null; n=$((n+1)); done; echo $n';
  const r = compose(['exec', '-T', 'redis', 'sh', '-c', script]);
  if (r.status !== 0) {
    warn(
      `No se pudo limpiar el límite de pedidos en Redis: ${r.stderr.trim()}`,
    );
    return;
  }
  info(`Contadores del límite de pedidos borrados: ${r.stdout.trim() || 0}`);
}

/** ¿El contenedor tiene la misma SEED_ADMIN_PASSWORD que el .env? (sin mostrarla) */
function containerPasswordMatches(env) {
  const r = compose([
    'exec',
    '-T',
    'backend',
    'node',
    '-e',
    "process.stdout.write(require('crypto').createHash('sha256').update(process.env.SEED_ADMIN_PASSWORD||'').digest('hex'))",
  ]);
  if (r.status !== 0) return null;
  return r.stdout.trim() === sha256(env.SEED_ADMIN_PASSWORD);
}

// ------------------------------------------------------------- pasos -------
function migrate() {
  step('Aplicando migraciones (prisma migrate deploy)');
  composeOrFail(
    [
      'exec',
      '-T',
      'backend',
      './node_modules/.bin/prisma',
      'migrate',
      'deploy',
    ],
    'migraciones',
  );
}

function seed(
  script = SEED_JS,
  titulo = 'Cargando los datos de prueba (seed completa)',
) {
  step(titulo);
  const has = compose(['exec', '-T', 'backend', 'test', '-f', script]);
  if (has.status !== 0) {
    fail(
      `La imagen del backend no trae ${script} (es anterior a este script).\n` +
        '    Reconstruila con `docker compose up -d --build` en la raíz y repetí.',
    );
  }
  composeOrFail(['exec', '-T', 'backend', 'node', script], 'seed');
}

function clearStatsCache() {
  step('Limpiando la caché de estadísticas en Redis');
  const script =
    'n=0; for p in "stats:*" "dashboard:*"; do ' +
    'for k in $(redis-cli --scan --pattern "$p"); do ' +
    'redis-cli DEL "$k" >/dev/null; n=$((n+1)); done; done; echo $n';
  const r = compose(['exec', '-T', 'redis', 'sh', '-c', script]);
  if (r.status !== 0) fail(`No se pudo limpiar Redis:\n${r.stderr.trim()}`);
  info(`Claves borradas: ${r.stdout.trim() || 0}`);
}

function tableCounts() {
  // count(*) exacto de cada tabla en una sola consulta.
  const sql = `
    SELECT table_name,
           (xpath('/row/c/text()', query_to_xml(
             format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name),
             false, true, '')))[1]::text::int
      FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
     ORDER BY table_name`;
  return psql(sql)
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => l.split('\t'));
}

function printSummary(env, { showPassword = false } = {}) {
  step('Resumen: registros por tabla');
  const rows = tableCounts();
  const width = Math.max(...rows.map(([t]) => t.length), 5);
  for (const [t, n] of rows) info(`${t.padEnd(width)}  ${n.padStart(6)}`);

  const webPort = publishedPort('frontend', 80) ?? '8080';
  const minioPort = publishedPort('minio', 9001);
  const email = env.SEED_ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL;
  step('Cómo entrar');
  info(`Web:         http://localhost:${webPort}`);
  info(`Panel:       http://localhost:${webPort}/admin/login`);
  info(`Usuario:     ${email}`);
  if (showPassword) {
    info(`Contraseña:  ${env.SEED_ADMIN_PASSWORD}`);
    info(
      `             (guardada en ${ENV_FILE}, variable SEED_ADMIN_PASSWORD)`,
    );
  } else {
    info(`Contraseña:  la de SEED_ADMIN_PASSWORD en ${ENV_FILE}`);
  }
  if (minioPort) info(`MinIO:       http://localhost:${minioPort} (consola)`);
  info('Studio:      npm run db:studio:docker   (desde backend/)');
  info(
    'Ver usuario y contraseña en cualquier momento: npm run admin:credenciales',
  );
}

async function confirmFresh(yes) {
  warn(
    bold(
      'setup --fresh BORRA la base, Redis y los archivos subidos de este stack ' +
        '(docker compose down -v) y crea un .env nuevo con secretos nuevos.',
    ),
  );
  if (yes) {
    info('--yes: se omite la confirmación.');
    return;
  }
  if (!process.stdin.isTTY) {
    fail(
      'Sin terminal interactiva: confirmá con `npm run setup -- --fresh --yes`.',
    );
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question('    Escribí "borrar" para continuar: '))
    .trim()
    .toLowerCase();
  rl.close();
  if (answer !== 'borrar') fail('Cancelado: no se borró nada.');
}

async function confirmReset(yes) {
  warn(
    bold(
      'db:demo:reset BORRA TODO el contenido de la base de Docker ' +
        '(DROP SCHEMA public CASCADE): usuarios, inscripciones, noticias, ' +
        'auditoría y todo lo cargado a mano.',
    ),
  );
  info('Los archivos ya subidos a MinIO no se borran (quedan huérfanos).');
  if (yes) {
    info('--yes: se omite la confirmación.');
    return;
  }
  if (!process.stdin.isTTY) {
    fail(
      'Sin terminal interactiva: confirmá con `npm run db:demo:reset -- --yes`.',
    );
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question('    Escribí "borrar" para continuar: '))
    .trim()
    .toLowerCase();
  rl.close();
  if (answer !== 'borrar') fail('Cancelado: la base quedó como estaba.');
}

// ------------------------------------------------------------ comandos -----
async function cmdSetup({ fresh, yes }) {
  assertDocker();

  if (fresh) {
    await confirmFresh(yes);
    step('Empezando de cero: bajando el stack y borrando sus volúmenes');
    composeOrFail(['down', '-v', '--remove-orphans'], 'docker compose down -v');
    if (existsSync(ENV_FILE)) {
      const backup = `${ENV_FILE}.anterior-${Date.now()}`;
      renameSync(ENV_FILE, backup);
      info(`El .env anterior quedó como ${backup}`);
    }
  }

  step('Archivo de secretos (.env de la raíz)');
  let created = false;
  if (existsSync(ENV_FILE)) {
    info(`${ENV_FILE} ya existe: no se toca.`);
  } else if (postgresVolumeExists()) {
    // La base ya se inicializó con la DB_PASSWORD y la contraseña del admin de
    // un .env anterior. Uno nuevo traería otros secretos al azar: Postgres
    // rechazaría la conexión y el admin no podría entrar. No se inventa nada.
    fail(
      `No existe ${ENV_FILE}, pero la base de un arranque anterior sí ` +
        `(volumen ${POSTGRES_VOLUME}).\n` +
        '    Un .env nuevo tendría otras contraseñas y no abriría esa base. Elegí:\n' +
        '      a) Recuperar el .env anterior (otra copia del proyecto, un compañero).\n' +
        '      b) Empezar de cero (BORRA la base y los archivos subidos):\n' +
        '           npm run setup -- --fresh',
    );
  } else {
    createRootEnv();
    created = true;
    info(`Creado ${ENV_FILE} con secretos al azar (no se commitea).`);
  }
  const env = readRootEnv();

  step(
    'Construyendo y levantando el stack (puede tardar unos minutos la primera vez)',
  );
  stackUp({ build: true });

  // El primer arranque con la base vacía ya corre la seed antes de que la API
  // quede sana. Si no la corrió (SEED_ON_START=false), se carga acá.
  const users = Number(psql('SELECT count(*) FROM users'));
  if (users === 0) {
    migrate();
    seed();
    clearStatsCache();
  } else {
    step('Datos de prueba');
    info(
      'La base tiene datos (en el primer arranque la seed corre sola). ' +
        'Para recargarlos: npm run db:demo',
    );
  }

  printSummary(env, { showPassword: created });
  console.log(`\n${bold('Listo.')}`);
}

async function cmdDemo({ reset, yes }) {
  assertDocker();
  const env = readRootEnv();

  step('Levantando el stack si hace falta');
  stackUp();

  if (reset) {
    await confirmReset(yes);
    step('Vaciando la base (DROP SCHEMA public CASCADE)');
    psql('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    info('Base vacía.');
  }

  migrate();
  seed();
  clearStatsCache();
  printSummary(env);
  if (reset) warn('La base se reseteó: quedó sólo con los datos de prueba.');
  console.log(`\n${bold('Listo.')}`);
}

async function confirmColoquio(yes) {
  warn(
    bold(
      'db:demo:coloquio BORRA TODO: la base de Docker (usuarios, inscripciones, ' +
        'noticias, auditoría y todo lo cargado a mano) y los archivos subidos a MinIO.',
    ),
  );
  info(
    'Después queda sólo el admin del .env: los demás usuarios hay que crearlos de nuevo.',
  );
  if (yes) {
    info('--yes: se omite la confirmación.');
    return;
  }
  if (!process.stdin.isTTY) {
    fail(
      'Sin terminal interactiva: confirmá con `npm run db:demo:coloquio -- --yes`.',
    );
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question('    Escribí "borrar" para continuar: '))
    .trim()
    .toLowerCase();
  rl.close();
  if (answer !== 'borrar') fail('Cancelado: no se borró nada.');
}

async function cmdColoquio({ yes }) {
  assertDocker();
  const env = readRootEnv();
  await confirmColoquio(yes);

  // Con --build: la semilla y las fotos de las sedes viajan dentro de la
  // imagen, así que hay que construirla con el código de este checkout.
  step('Construyendo y levantando el stack');
  stackUp({ build: true });

  migrate();
  seed(
    COLOQUIO_JS,
    'Cargando la semilla del coloquio (borra todo y carga de nuevo)',
  );
  clearStatsCache();
  printSummary(env);
  warn(
    'Las sesiones abiertas se cerraron: volvé a iniciar sesión en el panel.',
  );
  console.log(`\n${bold('Listo.')}`);
}

async function cmdCredenciales() {
  const env = readRootEnv();
  const email = env.SEED_ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL;
  step('Credenciales del panel (stack Docker local)');
  info(
    `Panel:       http://localhost:${publishedPort('frontend', 80) ?? '8080'}/admin/login`,
  );
  info(`Usuario:     ${email}`);
  info(`Contraseña:  ${env.SEED_ADMIN_PASSWORD}`);
  info(`             (SEED_ADMIN_PASSWORD en ${ENV_FILE})`);

  if (run('docker', ['info']).status !== 0) {
    warn('Docker no está andando: no se pudo comprobar el login.');
    return;
  }
  const coincide = containerPasswordMatches(env);
  if (coincide === null) {
    info('El backend no está corriendo: levantalo con `docker compose up -d`.');
    return;
  }
  if (!coincide) {
    warn(
      'El contenedor arrancó con otra SEED_ADMIN_PASSWORD (el .env cambió después). ' +
        'Corré `npm run admin:sync`.',
    );
    return;
  }
  const aceptada = adminPasswordAccepted();
  if (aceptada === null) {
    warn(
      'No se pudo comprobar (¿imagen vieja?). Reconstruí con `docker compose up -d --build`.',
    );
  } else if (aceptada) {
    info('Comprobado: la base acepta esta contraseña.');
    info(
      'Si el panel responde "demasiados intentos", corré `npm run admin:sync` ' +
        '(limpia los bloqueos).',
    );
  } else {
    warn('La base tiene otra contraseña. Corré `npm run admin:sync`.');
  }
}

async function cmdAdminSync() {
  assertDocker();
  const env = readRootEnv();
  step('Aplicando el .env al stack (recrea el backend si cambió algo)');
  stackUp();
  const has = compose(['exec', '-T', 'backend', 'test', '-f', SYNC_ADMIN_JS]);
  if (has.status !== 0) {
    fail(
      `La imagen del backend no trae ${SYNC_ADMIN_JS}.\n` +
        '    Reconstruila con `docker compose up -d --build` en la raíz y repetí.',
    );
  }
  step('Alineando la contraseña del administrador con el .env');
  composeOrFail(['exec', '-T', 'backend', 'node', SYNC_ADMIN_JS], 'sync-admin');
  // Intentos con la contraseña vieja dejan dos bloqueos: el límite de 5 logins
  // cada 15 minutos por IP (en Redis) y el bloqueo por cuenta (en Redis, que
  // sync-admin ya borró, y en la memoria del backend). Se sueltan los dos.
  step('Soltando los bloqueos por intentos de login');
  clearRateLimits();
  composeOrFail(['restart', 'backend'], 'reiniciar el backend');
  stackUp({ services: ['backend'] });
  if (adminPasswordAccepted())
    info('Comprobado: la base acepta la contraseña del .env.');
  else
    warn(
      'La base sigue sin aceptar la contraseña: revisá los logs del backend.',
    );
  info(`Usuario: ${env.SEED_ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL}`);
  info('Contraseña: npm run admin:credenciales');
}

async function cmdStudio(extraArgs) {
  assertDocker();
  const env = readRootEnv();

  const cli = join(BACKEND_DIR, 'node_modules', 'prisma', 'build', 'index.js');
  if (!existsSync(cli)) {
    fail('Prisma Studio corre en tu PC: primero `npm install` en backend/.');
  }

  step('Levantando Postgres si hace falta');
  stackUp({ services: ['postgres'] });
  const port = publishedPort('postgres', 5432);
  if (!port)
    fail('Postgres no publica un puerto en la PC (revisá docker-compose.yml).');

  const url =
    `postgresql://${DB_USER}:${encodeURIComponent(env.DB_PASSWORD)}` +
    `@127.0.0.1:${port}/${DB_NAME}?schema=public`;
  step(
    `Prisma Studio → base de Docker (127.0.0.1:${port}). Ctrl+C para salir.`,
  );
  // DATABASE_URL va por el entorno del proceso: prisma.config.ts carga
  // backend/.env con dotenv, que no pisa variables ya definidas.
  const child = spawn(process.execPath, [cli, 'studio', ...extraArgs], {
    cwd: BACKEND_DIR,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'inherit',
    windowsHide: true,
  });
  const forward = (sig) => () => child.kill(sig);
  process.on('SIGINT', forward('SIGINT'));
  process.on('SIGTERM', forward('SIGTERM'));
  child.on('exit', (code, signal) => process.exit(signal ? 0 : (code ?? 0)));
}

// ---------------------------------------------------------------- main -----
const USAGE = `Uso: node scripts/docker-dev.mjs <comando>
  setup [--fresh] [--yes] PC nueva: .env + build + stack + datos de prueba
                          (--fresh borra los volúmenes y crea un .env nuevo)
  credenciales          muestra usuario y contraseña del panel y comprueba que la base la acepte
  admin-sync            alinea la contraseña del admin con el .env
  demo [--reset] [--yes]  recarga los datos de prueba (--reset vacía la base antes)
  coloquio [--yes]      semilla del coloquio final: borra base y archivos y carga todo de nuevo
  studio [args]         Prisma Studio contra la base de Docker`;

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const flags = new Set(rest);
  switch (command) {
    case 'setup':
      return cmdSetup({
        fresh: flags.has('--fresh'),
        yes: flags.has('--yes') || flags.has('-y'),
      });
    case 'credenciales':
      return cmdCredenciales();
    case 'admin-sync':
      return cmdAdminSync();
    case 'demo':
      return cmdDemo({
        reset: flags.has('--reset'),
        yes: flags.has('--yes') || flags.has('-y'),
      });
    case 'coloquio':
      return cmdColoquio({ yes: flags.has('--yes') || flags.has('-y') });
    case 'studio':
      return cmdStudio(rest);
    default:
      console.log(USAGE);
      process.exitCode = command ? 1 : 0;
  }
}

main().catch((e) => {
  if (e instanceof Fatal) {
    console.error(`\n${paint('31', '[x]')} ${e.message}`);
  } else {
    console.error(e);
  }
  process.exit(1);
});
