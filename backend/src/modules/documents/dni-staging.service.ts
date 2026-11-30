// ===========================================
// Staging del DNI — subida previa a la inscripción
// ===========================================
//
// El DNI (frente y dorso) es el único documento obligatorio y tiene que estar
// cargado ANTES de enviar la inscripción. Pero el `participantId` recién existe
// después de crearla, así que el archivo se sube primero a una zona de paso y
// la inscripción lo reclama con un token:
//
//   1. `POST /documents/staging` guarda el archivo en `staging/<uuid>-<nombre>`
//      y devuelve un `stagingToken` firmado (HMAC-SHA256) con la clave del
//      objeto, el tipo de documento, quién lo subió y cuándo vence (2 h).
//   2. El alta (individual o de plantel) manda un token por cada lado del DNI.
//      Se verifica firma, vencimiento, tipo, dueño y que el objeto siga
//      existiendo; se copia a su clave definitiva y, adentro de la misma
//      transacción que crea la inscripción, se registran las filas `Document`.
//   3. Con el alta confirmada se borra el objeto de staging. Si algo falla, se
//      borran las copias y el staging queda para reintentar.
//   4. Lo que nadie reclamó lo barre `sweepExpired` (ver el scheduler).
//
// El token NO es una credencial de lectura: sólo sirve para inscribir, y sólo
// para el usuario que subió el archivo. No hay tabla nueva: la firma alcanza.
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { DocumentStatus, DocumentType, Prisma } from '@prisma/client';
import { MinioService } from './minio.service';

/** Prefijo de la zona de paso. Todo lo que cuelga de acá es provisorio. */
export const STAGING_PREFIX = 'staging/';

/** Carpeta definitiva de los DNI cargados con la inscripción. */
const FINAL_FOLDER = 'participants/inscripciones';

/** Vigencia del token y del objeto en staging: 2 horas. */
export const STAGING_TTL_MS = 2 * 60 * 60 * 1000;

/** Tipos que se pueden subir por staging. */
export const STAGING_DOCUMENT_TYPES = [
  DocumentType.DNI_FRENTE,
  DocumentType.DNI_DORSO,
] as const;

export type StagingDocumentType = (typeof STAGING_DOCUMENT_TYPES)[number];

const LADO: Record<StagingDocumentType, string> = {
  DNI_FRENTE: 'frente',
  DNI_DORSO: 'dorso',
};

/** Contenido firmado del token. Nombres cortos para no inflarlo. */
interface TokenPayload {
  /** Clave del objeto en MinIO. */
  k: string;
  /** Tipo de documento. */
  t: StagingDocumentType;
  /** Vencimiento (epoch ms). */
  e: number;
  /** Usuario que subió el archivo. */
  u: string;
  /** Nombre original. */
  n: string;
  /** Mimetype canónico (ya normalizado por el pipe de firma). */
  m: string;
  /** Tamaño en bytes. */
  s: number;
}

export interface StageResult {
  stagingToken: string;
  documentType: StagingDocumentType;
  originalName: string;
  fileSize: number;
  expiresAt: string;
}

/** Un archivo de staging ya verificado. */
export interface StagedFile {
  key: string;
  documentType: StagingDocumentType;
  originalName: string;
  mimeType: string;
  fileSize: number;
}

/** Las dos caras de un DNI ya verificadas. */
export interface StagedDni {
  frente: StagedFile;
  dorso: StagedFile;
}

/** Archivo ya copiado a su clave definitiva (todavía sin fila en la base). */
export interface PromotedFile {
  fileKey: string;
  documentType: StagingDocumentType;
  originalName: string;
  mimeType: string;
  fileSize: number;
}

export interface PromotedDni {
  frente: PromotedFile;
  dorso: PromotedFile;
}

/** Quién tiene que presentar su DNI y con qué tokens. */
export interface DniClaim {
  firstName: string;
  lastName: string;
  dniFrenteToken?: string | null;
  dniDorsoToken?: string | null;
}

@Injectable()
export class DniStagingService {
  private readonly logger = new Logger(DniStagingService.name);

  constructor(
    private readonly minio: MinioService,
    private readonly config: ConfigService,
  ) {}

  // -------------------------------------------------
  // Token
  // -------------------------------------------------

  /**
   * Clave de firma derivada del secreto de acceso con una etiqueta propia: un
   * token de staging no se puede confundir con ningún otro uso del secreto.
   */
  private signingKey(): Buffer {
    const secret = this.config.get<string>('jwt.accessSecret');
    if (!secret) {
      throw new Error('Falta JWT_ACCESS_SECRET para firmar el staging');
    }
    return createHmac('sha256', secret).update('dni-staging-v1').digest();
  }

  private sign(body: string): string {
    return createHmac('sha256', this.signingKey())
      .update(body)
      .digest('base64url');
  }

  private encode(payload: TokenPayload): string {
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
      'base64url',
    );
    return `${body}.${this.sign(body)}`;
  }

  /** Devuelve el contenido si la firma es válida y no venció; si no, `null`. */
  private decode(token: string, now: number): TokenPayload | null {
    const [body, signature, ...resto] = token.split('.');
    if (!body || !signature || resto.length > 0) return null;

    const esperada = Buffer.from(this.sign(body));
    const recibida = Buffer.from(signature);
    if (
      esperada.length !== recibida.length ||
      !timingSafeEqual(esperada, recibida)
    ) {
      return null;
    }

    try {
      const payload = JSON.parse(
        Buffer.from(body, 'base64url').toString('utf8'),
      ) as Partial<TokenPayload>;
      if (
        typeof payload.k !== 'string' ||
        !payload.k.startsWith(STAGING_PREFIX) ||
        !STAGING_DOCUMENT_TYPES.includes(payload.t as StagingDocumentType) ||
        typeof payload.e !== 'number' ||
        typeof payload.u !== 'string' ||
        typeof payload.n !== 'string' ||
        typeof payload.m !== 'string' ||
        typeof payload.s !== 'number'
      ) {
        return null;
      }
      if (payload.e <= now) return null;
      return payload as TokenPayload;
    } catch {
      return null;
    }
  }

  // -------------------------------------------------
  // Subida
  // -------------------------------------------------

  /**
   * Guarda el archivo (ya validado por el pipe de firma) en staging y devuelve
   * el token. La clave NO sale en la respuesta: viaja dentro del token firmado.
   */
  async stage(
    file: Express.Multer.File,
    documentType: StagingDocumentType,
    userId: string,
    now: number = Date.now(),
  ): Promise<StageResult> {
    if (!file) {
      throw new BadRequestException('No se adjuntó ningún archivo');
    }
    if (!STAGING_DOCUMENT_TYPES.includes(documentType)) {
      throw new BadRequestException(
        'Por acá sólo se puede subir el DNI (frente o dorso)',
      );
    }

    const key = await this.minio.uploadFile(
      file,
      STAGING_PREFIX.slice(0, -1),
      file.originalname,
    );

    const originalName = (file.originalname ?? '').slice(0, 120);
    const expires = now + STAGING_TTL_MS;
    const stagingToken = this.encode({
      k: key,
      t: documentType,
      e: expires,
      u: userId,
      n: originalName,
      m: file.mimetype,
      s: file.size,
    });

    return {
      stagingToken,
      documentType,
      originalName,
      fileSize: file.size,
      expiresAt: new Date(expires).toISOString(),
    };
  }

  // -------------------------------------------------
  // Verificación
  // -------------------------------------------------

  /**
   * Verifica el DNI de cada persona del alta. Junta TODOS los problemas y los
   * devuelve en un solo 400 que nombra a cada persona, sin exponer tokens ni
   * claves: "Falta el DNI (frente) de Juan Pérez".
   *
   * El resultado respeta el orden de `claims`.
   */
  async verifyClaims(
    claims: DniClaim[],
    userId: string,
    now: number = Date.now(),
  ): Promise<StagedDni[]> {
    const usados = new Set<string>();

    const resultados = await Promise.all(
      claims.map(async (claim) => {
        const problemas: string[] = [];
        const nombre = `${claim.firstName} ${claim.lastName}`.trim();
        const verificar = async (
          token: string | null | undefined,
          tipo: StagingDocumentType,
        ): Promise<StagedFile | null> => {
          const lado = LADO[tipo];
          if (!token || typeof token !== 'string') {
            problemas.push(`Falta el DNI (${lado}) de ${nombre}`);
            return null;
          }
          const payload = this.decode(token, now);
          if (!payload || payload.t !== tipo || payload.u !== userId) {
            problemas.push(
              `El DNI (${lado}) de ${nombre} no es válido o venció. Volvé a subirlo`,
            );
            return null;
          }
          if (usados.has(payload.k)) {
            problemas.push(
              `El DNI (${lado}) de ${nombre} repite un archivo ya usado por otro DNI. Subí el correcto`,
            );
            return null;
          }
          usados.add(payload.k);
          const stat = await this.minio.statObject(payload.k);
          if (!stat) {
            problemas.push(
              `El DNI (${lado}) de ${nombre} venció o ya se usó. Volvé a subirlo`,
            );
            return null;
          }
          return {
            key: payload.k,
            documentType: tipo,
            originalName: payload.n,
            mimeType: payload.m,
            fileSize: payload.s,
          };
        };

        const [frente, dorso] = await Promise.all([
          verificar(claim.dniFrenteToken, DocumentType.DNI_FRENTE),
          verificar(claim.dniDorsoToken, DocumentType.DNI_DORSO),
        ]);
        return {
          dni: frente && dorso ? { frente, dorso } : null,
          problemas: [...problemas].sort(),
        };
      }),
    );

    // Se informan en el orden del plantel, no en el de llegada de las respuestas.
    const todos = resultados.flatMap((r) => r.problemas);
    if (todos.length > 0) {
      throw new BadRequestException(todos.join('. '));
    }
    return resultados.map((r) => r.dni as StagedDni);
  }

  // -------------------------------------------------
  // Consumo
  // -------------------------------------------------

  /**
   * Copia los archivos verificados a su clave definitiva. Si una copia falla,
   * borra las que ya había hecho: no quedan objetos sueltos.
   */
  async promote(staged: StagedDni[]): Promise<PromotedDni[]> {
    const hechos: string[] = [];
    const copiar = async (file: StagedFile): Promise<PromotedFile> => {
      const fileKey = await this.minio.copyObject(
        file.key,
        FINAL_FOLDER,
        file.originalName,
      );
      hechos.push(fileKey);
      return {
        fileKey,
        documentType: file.documentType,
        originalName: file.originalName,
        mimeType: file.mimeType,
        fileSize: file.fileSize,
      };
    };

    try {
      return await Promise.all(
        staged.map(async (dni) => ({
          frente: await copiar(dni.frente),
          dorso: await copiar(dni.dorso),
        })),
      );
    } catch (error) {
      await this.deleteQuietly(hechos);
      throw error;
    }
  }

  /**
   * Registra las filas `Document` del DNI DENTRO de la transacción del alta.
   * Mismo criterio que una subida normal: la versión anterior del mismo tipo
   * queda como reemplazada y la nueva entra PENDIENTE de revisión.
   */
  async attach(
    tx: Prisma.TransactionClient,
    items: Array<{ participantId: string; dni: PromotedDni }>,
  ): Promise<void> {
    if (items.length === 0) return;

    await tx.document.updateMany({
      where: {
        participantId: { in: items.map((i) => i.participantId) },
        documentType: { in: [...STAGING_DOCUMENT_TYPES] },
        status: { in: ['PENDIENTE', 'APROBADO', 'RECHAZADO'] },
      },
      data: {
        status: DocumentStatus.RECHAZADO,
        rejectionNote: 'Reemplazado por una versión más reciente',
      },
    });

    await tx.document.createMany({
      data: items.flatMap(({ participantId, dni }) =>
        [dni.frente, dni.dorso].map((file) => ({
          participantId,
          documentType: file.documentType,
          fileKey: file.fileKey,
          originalName: file.originalName,
          mimeType: file.mimeType,
          fileSize: file.fileSize,
          status: DocumentStatus.PENDIENTE,
        })),
      ),
    });
  }

  /** Alta confirmada: se borran los objetos de staging (el barrido es la red de seguridad). */
  async discardStaged(staged: StagedDni[]): Promise<void> {
    await this.deleteQuietly(
      staged.flatMap((d) => [d.frente.key, d.dorso.key]),
    );
  }

  /** Alta fallida: se borran las copias definitivas; el staging queda para reintentar. */
  async discardPromoted(promoted: PromotedDni[]): Promise<void> {
    await this.deleteQuietly(
      promoted.flatMap((d) => [d.frente.fileKey, d.dorso.fileKey]),
    );
  }

  /** Borrado de mejor esfuerzo: nunca tira, sólo deja constancia. */
  private async deleteQuietly(keys: string[]): Promise<void> {
    await Promise.all(
      keys.map((key) =>
        this.minio.deleteFile(key).catch((error: unknown) => {
          this.logger.warn(
            `No se pudo borrar un objeto provisorio: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }),
      ),
    );
  }

  // -------------------------------------------------
  // Barrido
  // -------------------------------------------------

  /**
   * Borra de `staging/` lo que lleva más que la vigencia del token: ya no
   * puede reclamarlo nadie. Devuelve cuántos objetos borró.
   */
  async sweepExpired(now: number = Date.now()): Promise<number> {
    const objetos = await this.minio.listObjects(STAGING_PREFIX);
    const vencidos = objetos.filter(
      (o) => now - o.lastModified.getTime() > STAGING_TTL_MS,
    );
    await this.deleteQuietly(vencidos.map((o) => o.name));
    return vencidos.length;
  }
}
