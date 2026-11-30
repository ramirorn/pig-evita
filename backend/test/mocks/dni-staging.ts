// ===========================================
// DNI en staging para los tests de inscripción
// ===========================================
//
// El alta (individual o de plantel) exige un token por cada cara del DNI. Estos
// tests no prueban el staging sino otra cosa (alcance, atomicidad, PII…), así
// que reciben el `DniStagingService` REAL —firma, vencimiento, tipo y dueño se
// verifican de verdad— con un MinIO en memoria y tokens emitidos por helper.
import { randomUUID } from 'node:crypto';
import type { Provider } from '@nestjs/common';
import {
  DniStagingService,
  STAGING_TTL_MS,
  type StagingDocumentType,
} from '../../src/modules/documents/dni-staging.service';

export const SECRETO_DE_PRUEBA = 'secreto-de-prueba-de-al-menos-32-caracteres';

export interface MinioEnMemoria {
  uploadFile: jest.Mock;
  statObject: jest.Mock;
  copyObject: jest.Mock;
  deleteFile: jest.Mock;
  listObjects: jest.Mock;
}

export function crearDniStaging() {
  /** clave → fecha de última modificación. */
  const objetos = new Map<string, Date>();

  const minio: MinioEnMemoria = {
    uploadFile: jest.fn((file: Express.Multer.File, folder: string) => {
      const key = `${folder}/${randomUUID()}-dni.png`;
      objetos.set(key, new Date());
      return Promise.resolve(key);
    }),
    statObject: jest.fn((key: string) => {
      const lastModified = objetos.get(key);
      return Promise.resolve(lastModified ? { size: 10, lastModified } : null);
    }),
    copyObject: jest.fn((source: string, folder: string) => {
      if (!objetos.has(source)) return Promise.reject(new Error('no existe'));
      const key = `${folder}/${randomUUID()}-dni.png`;
      objetos.set(key, new Date());
      return Promise.resolve(key);
    }),
    deleteFile: jest.fn((key: string) => {
      objetos.delete(key);
      return Promise.resolve();
    }),
    listObjects: jest.fn((prefix: string) =>
      Promise.resolve(
        [...objetos.entries()]
          .filter(([name]) => name.startsWith(prefix))
          .map(([name, lastModified]) => ({ name, lastModified })),
      ),
    ),
  };

  const config = {
    get: (key: string) =>
      key === 'jwt.accessSecret' ? SECRETO_DE_PRUEBA : undefined,
  };

  const service = new DniStagingService(minio as never, config as never);

  /** Emite un token válido para un archivo que "ya está" en staging. */
  function token(
    tipo: StagingDocumentType,
    userId: string,
    opciones: { vence?: number } = {},
  ): string {
    const key = `staging/${randomUUID()}-dni.png`;
    objetos.set(key, new Date());
    const priv = service as unknown as {
      encode: (payload: Record<string, unknown>) => string;
    };
    return priv.encode({
      k: key,
      t: tipo,
      e: opciones.vence ?? Date.now() + STAGING_TTL_MS,
      u: userId,
      n: 'dni.png',
      m: 'image/png',
      s: 10,
    });
  }

  /** Los dos tokens que pide el alta de una persona. */
  function tokens(userId: string) {
    return {
      dniFrenteToken: token('DNI_FRENTE', userId),
      dniDorsoToken: token('DNI_DORSO', userId),
    };
  }

  const provider: Provider = { provide: DniStagingService, useValue: service };

  return { service, minio, objetos, token, tokens, provider };
}

/**
 * `DniStagingService` permisivo para los barridos que prueban OTRA cosa
 * (alcance territorial) y arman bodies genéricos: acepta cualquier token, copia
 * "en el aire" y no toca nada. Lo real se prueba en `dni-staging.e2e-spec.ts`.
 */
export function crearDniStagingPermisivo() {
  const archivo = (documentType: StagingDocumentType) => ({
    key: 'staging/falso',
    fileKey: 'participants/inscripciones/falso',
    documentType,
    originalName: 'dni.png',
    mimeType: 'image/png',
    fileSize: 10,
  });
  const dni = () => ({
    frente: archivo('DNI_FRENTE'),
    dorso: archivo('DNI_DORSO'),
  });
  const servicio = {
    verifyClaims: jest.fn((claims: unknown[]) =>
      Promise.resolve(claims.map(dni)),
    ),
    promote: jest.fn((staged: unknown[]) => Promise.resolve(staged.map(dni))),
    attach: jest.fn(() => Promise.resolve()),
    discardStaged: jest.fn(() => Promise.resolve()),
    discardPromoted: jest.fn(() => Promise.resolve()),
    stage: jest.fn(
      (file: { originalname: string; size: number }, tipo: string) =>
        Promise.resolve({
          stagingToken: 'token-falso',
          documentType: tipo,
          originalName: file.originalname,
          fileSize: file.size,
          expiresAt: new Date(Date.now() + STAGING_TTL_MS).toISOString(),
        }),
    ),
    sweepExpired: jest.fn(() => Promise.resolve(0)),
  };
  const provider: Provider = {
    provide: DniStagingService,
    useValue: servicio,
  };
  return { servicio, provider };
}
