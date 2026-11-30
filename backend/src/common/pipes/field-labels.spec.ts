// ===========================================
// Every DTO field has a Spanish name
// ===========================================
//
// A field missing from ETIQUETAS_CAMPO reaches the user as «firstName» inside
// the error message. This test loads every DTO in src/, reads what
// class-validator registered, and fails naming each property without a label.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { getMetadataStorage } from 'class-validator';
import { ETIQUETAS_CAMPO } from './field-labels';

function archivosDto(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) return archivosDto(ruta);
    return /\.dto\.ts$/.test(nombre) ? [ruta] : [];
  });
}

describe('ETIQUETAS_CAMPO', () => {
  it('tiene un nombre en castellano para cada campo validado de los DTO', () => {
    const archivos = archivosDto(join(__dirname, '..', '..'));
    expect(archivos.length).toBeGreaterThan(10);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    for (const archivo of archivos) require(archivo);

    // `validationMetadatas` is a Map<target, metadata[]> in class-validator 0.14+.
    const storage = getMetadataStorage() as unknown as {
      validationMetadatas: Map<unknown, Array<{ propertyName: string }>>;
    };
    const propiedades = new Set<string>();
    for (const lista of storage.validationMetadatas.values()) {
      for (const meta of lista) propiedades.add(meta.propertyName);
    }
    expect(propiedades.size).toBeGreaterThan(20);

    const sinEtiqueta = [...propiedades]
      .filter((prop) => !(prop in ETIQUETAS_CAMPO))
      .sort();
    expect(sinEtiqueta).toEqual([]);
  });
});
