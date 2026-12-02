// ===========================================
// Venue "Cómo llegar" link
//
// The admin can paste the Google Maps link of a venue. The card opens it as
// is, so only Google Maps links pass (same allowlist as the backend, read from
// backend/src/modules/venues/maps-url.ts). Without a link, the card keeps the
// previous behaviour: a Google Maps search for the address.
//
// Bundles the real source with esbuild, like check-venues.mjs.
// Run with: npm run check:venue-maps
// ===========================================
import { execSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');
const SRC = path.join(RAIZ, 'src');
const BACKEND = path.resolve(RAIZ, '..', 'backend');
const SALIDA = path.join(RAIZ, 'node_modules', '.cache', 'check-venue-maps.mjs');

const problemas = [];
const verificaciones = [];
function comprobar(descripcion, condicion, detalle) {
  verificaciones.push(descripcion);
  if (!condicion) problemas.push(`${descripcion}${detalle ? ` — ${detalle}` : ''}`);
}

execSync(
  [
    'npx esbuild',
    `"${path.join(RAIZ, 'scripts', 'venue-maps.entry.ts')}"`,
    `"--outfile=${SALIDA}"`,
    '--bundle --format=esm --platform=node --log-level=error',
    `"--alias:@=${SRC}"`,
    '"--define:import.meta.env={\\"DEV\\":false}"',
  ].join(' '),
  { cwd: RAIZ, stdio: ['ignore', 'ignore', 'inherit'] },
);
const m = await import(pathToFileURL(SALIDA).href);

// 1. Same allowlist as the backend
const backend = await readFile(path.join(BACKEND, 'src', 'modules', 'venues', 'maps-url.ts'), 'utf8');
const hostsDe = (nombre) => {
  const bloque = backend.match(new RegExp(String.raw`const ${nombre} = new Set\(\[([\s\S]*?)\]\)`));
  return bloque ? [...bloque[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort() : null;
};
comprobar('hosts de Maps iguales al backend', JSON.stringify(hostsDe('HOSTS_DE_MAPS')) === JSON.stringify([...m.GOOGLE_MAPS_HOSTS].sort()), JSON.stringify(hostsDe('HOSTS_DE_MAPS')));
comprobar('hosts con ruta /maps iguales al backend', JSON.stringify(hostsDe('HOSTS_CON_RUTA_MAPS')) === JSON.stringify([...m.GOOGLE_MAPS_HOSTS_UNDER_MAPS_PATH].sort()), JSON.stringify(hostsDe('HOSTS_CON_RUTA_MAPS')));

// 2. Which links pass
const POLICIAL = 'https://www.google.com/maps/place/Polideportivo+Club+Policial/@-26.169305,-58.2039082,63a/data=!4m6!3m5!1s0x945caf6ef615fe53:0xbf03c5ea30fdb7c5';
for (const ok of ['https://maps.app.goo.gl/Lu6wZoyQKkw7LkGU9', POLICIAL, 'https://maps.google.com/?q=-26.17,-58.18', 'https://goo.gl/maps/abc', 'https://www.google.com.ar/maps/place/Formosa']) {
  comprobar(`acepta ${ok.slice(0, 45)}`, m.isGoogleMapsLink(ok));
}
for (const mal of ['http://maps.app.goo.gl/x', 'https://evil.example.com/maps', 'https://google.com.evil.example/maps', 'https://www.google.com/search?q=x', 'https://goo.gl/abc', 'https://u:p@maps.app.goo.gl/x', 'javascript:alert(1)', 'cerca de la plaza', '', null]) {
  comprobar(`rechaza ${String(mal).slice(0, 45)}`, !m.isGoogleMapsLink(mal));
}

// 3. What "Cómo llegar" opens
const sede = { address: 'José María Uriburu 1365', locality: 'Formosa' };
comprobar('con link guardado abre ese link', m.venueDirectionsUrl({ ...sede, mapsUrl: 'https://maps.app.goo.gl/QtHLtjUQmeVkfty59' }) === 'https://maps.app.goo.gl/QtHLtjUQmeVkfty59');
const busqueda = m.venueDirectionsUrl({ ...sede, mapsUrl: null });
comprobar('sin link busca la dirección (comportamiento previo)', busqueda?.startsWith('https://maps.google.com/?q=') && busqueda.includes('Uriburu'), busqueda);
const ajeno = m.venueDirectionsUrl({ ...sede, mapsUrl: 'https://evil.example.com/maps' });
comprobar('un link guardado que no es de Maps no se abre: cae a la búsqueda', ajeno?.startsWith('https://maps.google.com/?q='), ajeno);

// 4. Form schema
const base = { name: 'Sede', address: 'Calle 1', department: 'Formosa', locality: 'Formosa' };
const conLink = m.venueSchema.safeParse({ ...base, mapsUrl: '  https://maps.app.goo.gl/Lu6wZoyQKkw7LkGU9 ' });
comprobar('formulario: acepta un link de Maps y lo recorta', conLink.success && conLink.data.mapsUrl === 'https://maps.app.goo.gl/Lu6wZoyQKkw7LkGU9');
const vacio = m.venueSchema.safeParse({ ...base, mapsUrl: '' });
comprobar('formulario: vacío es válido (sin link)', vacio.success && !vacio.data.mapsUrl);
const otro = m.venueSchema.safeParse({ ...base, mapsUrl: 'https://evil.example.com/maps' });
comprobar('formulario: rechaza un link que no es de Maps con un mensaje que dice qué hacer', !otro.success && /Google Maps/.test(otro.error.issues[0]?.message ?? ''));
const sinCampo = m.venueSchema.safeParse(base);
comprobar('formulario: sin el campo sigue siendo válido (comportamiento previo)', sinCampo.success);

if (problemas.length) {
  console.error(`✗ check:venue-maps — ${problemas.length} de ${verificaciones.length} verificaciones fallaron:`);
  for (const p of problemas) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`✓ check:venue-maps — ${verificaciones.length} verificaciones`);
