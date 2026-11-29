// ===========================================
// Guardia: toda acción y entidad auditada tiene etiqueta en castellano
// ===========================================
//
// Recorre el código del backend y junta cada acción (`AuditAction`, literales
// de `@Audit({ action })` y de `auditService.log`) y cada entidad (primer
// segmento de `@Controller`, `entity: '...'`). Falla si alguna no está en el
// catálogo, y —si el repo trae el frontend— si el frontend no la tiene
// etiquetada en castellano. Así una acción nueva en inglés no llega a la
// pantalla de auditoría sin traducir.
// ===========================================
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { AuditAction } from '../../common/constants';
import { ACCIONES_AUDITADAS_EXTRA, ENTIDADES_AUDITADAS } from './audit-catalog';

const RAIZ_SRC = join(__dirname, '..', '..');
const ETIQUETAS_FRONT = join(
  __dirname,
  '..',
  '..',
  '..',
  '..',
  'frontend',
  'src',
  'lib',
  'audit',
  'auditLabels.ts',
);

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) return archivos(ruta);
    return ruta.endsWith('.ts') && !ruta.endsWith('.spec.ts') ? [ruta] : [];
  });
}

const FUENTES = archivos(RAIZ_SRC).map((ruta) => readFileSync(ruta, 'utf8'));
const CODIGO = FUENTES.join('\n');

/** Claves de un objeto literal `export const NOMBRE ... = { CLAVE: '...' }` del frontend. */
function clavesDelFrontend(nombre: string): string[] | null {
  if (!existsSync(ETIQUETAS_FRONT)) return null;
  const fuente = readFileSync(ETIQUETAS_FRONT, 'utf8');
  const inicio = fuente.indexOf(`export const ${nombre}`);
  if (inicio < 0) return [];
  const apertura = fuente.indexOf('= {', inicio);
  const cierre = fuente.indexOf('\n};', apertura);
  const cuerpo = fuente.slice(apertura, cierre);
  return [...cuerpo.matchAll(/^\s*(?:'([^']+)'|([A-Za-z_]+)):/gm)].map(
    (m) => m[1] ?? m[2],
  );
}

describe('catálogo de auditoría', () => {
  const acciones = new Set<string>([
    ...Object.values(AuditAction),
    ...ACCIONES_AUDITADAS_EXTRA,
  ]);

  it('toda acción escrita como literal en el código está en el catálogo', () => {
    const literales = new Set<string>();
    for (const m of CODIGO.matchAll(/\baction:\s*'([A-Z][A-Z_]+)'/g)) {
      literales.add(m[1]);
    }
    for (const m of CODIGO.matchAll(/return\s+'([A-Z][A-Z_]*)'/g)) {
      if (m[1] === 'READ') literales.add(m[1]);
    }
    // El mapa método → acción del interceptor y la acción por defecto de las lecturas.
    for (const m of CODIGO.matchAll(
      /(?:POST|PATCH|PUT|DELETE):\s*'([A-Z_]+)'/g,
    )) {
      literales.add(m[1]);
    }
    for (const m of CODIGO.matchAll(/options\.action \?\? '([A-Z_]+)'/g)) {
      literales.add(m[1]);
    }
    expect(literales.size).toBeGreaterThan(3);
    const sinCatalogar = [...literales].filter((a) => !acciones.has(a));
    expect(sinCatalogar).toEqual([]);
  });

  it('toda entidad escrita en el código está en el catálogo', () => {
    const entidades = new Set<string>(ENTIDADES_AUDITADAS);
    const vistas = new Set<string>();
    for (const m of CODIGO.matchAll(/@Controller\('([a-z_-]+)/g))
      vistas.add(m[1]);
    for (const m of CODIGO.matchAll(/\bentity:\s*'([A-Za-z_]+)'/g))
      vistas.add(m[1]);
    expect(vistas.size).toBeGreaterThan(10);
    const sinCatalogar = [...vistas].filter((e) => !entidades.has(e));
    expect(sinCatalogar).toEqual([]);
  });

  it('el frontend tiene etiqueta en castellano para cada acción', () => {
    const claves = clavesDelFrontend('AUDIT_ACTION_LABELS');
    if (claves === null) return; // backend desplegado sin el frontend
    const faltan = [...acciones].filter((a) => !claves.includes(a));
    expect(faltan).toEqual([]);
  });

  it('el frontend tiene etiqueta en castellano para cada entidad', () => {
    const claves = clavesDelFrontend('AUDIT_ENTITY_LABELS');
    if (claves === null) return;
    const faltan = ENTIDADES_AUDITADAS.filter((e) => !claves.includes(e));
    expect(faltan).toEqual([]);
  });
});
