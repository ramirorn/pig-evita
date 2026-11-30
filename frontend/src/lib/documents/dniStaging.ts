// ===========================================
// DNI previo a la inscripción (staging) — reglas sin React
// ===========================================
//
// El DNI (frente y dorso) es el único papel obligatorio y se sube ANTES de
// enviar la inscripción: el backend lo guarda en una zona de paso
// (`POST /documents/staging`) y devuelve un token que el alta reclama. El token
// vence a las 2 horas (`STAGING_TTL_MS` del backend).
//
// Todo lo que decide "este DNI está listo" vive acá, así el botón de enviar,
// el contador de integrantes sin DNI y el borrador del plantel salen de la
// misma cuenta, y `scripts/check-documents.mjs` lo verifica sobre el fuente.
import { DocumentType } from '@/types';

/** Mismo número que `STAGING_TTL_MS` del backend (2 horas). */
export const STAGING_TTL_MS = 2 * 60 * 60 * 1000;

/**
 * Margen antes del vencimiento real: un token que vence en 20 segundos no
 * llega vivo al servidor con una señal floja.
 */
export const STAGING_EXPIRY_MARGIN_MS = 2 * 60 * 1000;

/** Lo que el backend devuelve al subir una cara del DNI. */
export interface StagedFileRef {
  /** Token opaco que viaja en el alta (`dniFrenteToken` / `dniDorsoToken`). */
  token: string;
  originalName: string;
  fileSize: number;
  /** ISO 8601. */
  expiresAt: string;
}

/** Las dos caras del DNI de una persona, cada una cargada o no. */
export interface StagedDni {
  frente?: StagedFileRef;
  dorso?: StagedFileRef;
}

export type StagedSide = 'frente' | 'dorso';

export const STAGED_SIDES: readonly StagedSide[] = ['frente', 'dorso'];

export const STAGED_SIDE_TYPES: Record<
  StagedSide,
  DocumentType.DNI_FRENTE | DocumentType.DNI_DORSO
> = {
  frente: DocumentType.DNI_FRENTE,
  dorso: DocumentType.DNI_DORSO,
};

export const STAGED_SIDE_LABELS: Record<StagedSide, string> = {
  frente: 'DNI (frente)',
  dorso: 'DNI (dorso)',
};

/** `true` si el archivo subido sigue valiendo (con margen) en `now`. */
export function isStagedFileValid(file: StagedFileRef | undefined, now: number): boolean {
  if (!file || !file.token) return false;
  const expires = Date.parse(file.expiresAt);
  if (Number.isNaN(expires)) return false;
  return expires - STAGING_EXPIRY_MARGIN_MS > now;
}

export type StagedSideState = 'ok' | 'missing' | 'expired';

/** Estado de una cara: cargada y vigente, nunca cargada, o cargada pero vencida. */
export function stagedSideState(
  dni: StagedDni | undefined,
  side: StagedSide,
  now: number,
): StagedSideState {
  const file = dni?.[side];
  if (!file) return 'missing';
  return isStagedFileValid(file, now) ? 'ok' : 'expired';
}

/** Caras que todavía no están listas (faltan o vencieron), en orden frente → dorso. */
export function sidesNotReady(dni: StagedDni | undefined, now: number): StagedSide[] {
  return STAGED_SIDES.filter((side) => stagedSideState(dni, side, now) !== 'ok');
}

/** El DNI está listo para enviarse: las dos caras cargadas y vigentes. */
export function isDniReady(dni: StagedDni | undefined, now: number): boolean {
  return sidesNotReady(dni, now).length === 0;
}

/** Caras que estuvieron cargadas y vencieron (distinto de "nunca se subió"). */
export function expiredSides(dni: StagedDni | undefined, now: number): StagedSide[] {
  return STAGED_SIDES.filter((side) => stagedSideState(dni, side, now) === 'expired');
}

/** Los tokens que viajan en el body del alta (`undefined` si falta la cara). */
export function stagedTokens(dni: StagedDni | undefined): {
  dniFrenteToken: string | undefined;
  dniDorsoToken: string | undefined;
} {
  return {
    dniFrenteToken: dni?.frente?.token,
    dniDorsoToken: dni?.dorso?.token,
  };
}

/** Cambia una cara y devuelve el DNI nuevo (`null` la quita). */
export function withStagedSide(
  dni: StagedDni | undefined,
  side: StagedSide,
  file: StagedFileRef | null,
): StagedDni {
  const next: StagedDni = { ...dni };
  if (file) next[side] = file;
  else delete next[side];
  return next;
}

/** Forma que devuelve `POST /documents/staging` → referencia que se guarda. */
export function toStagedFileRef(response: {
  stagingToken: string;
  originalName: string;
  fileSize: number;
  expiresAt: string;
}): StagedFileRef {
  return {
    token: response.stagingToken,
    originalName: response.originalName,
    fileSize: response.fileSize,
    expiresAt: response.expiresAt,
  };
}

// -------------------------------------------------
// Texto
// -------------------------------------------------

/** "Falta el DNI (frente)." / "Faltan el DNI (frente) y el DNI (dorso)." */
export function describeSidesNotReady(dni: StagedDni | undefined, now: number): string | null {
  const pending = sidesNotReady(dni, now);
  if (pending.length === 0) return null;
  const [side] = pending;
  if (pending.length === 1 && side) {
    return stagedSideState(dni, side, now) === 'expired'
      ? `El ${STAGED_SIDE_LABELS[side]} venció: subilo de nuevo.`
      : `Falta el ${STAGED_SIDE_LABELS[side]}.`;
  }
  return 'Faltan el DNI (frente) y el DNI (dorso).';
}

/** Cuántos integrantes (de cualquier lista con `dniFiles`) no tienen el DNI listo. */
export function countWithoutDni(
  members: ReadonlyArray<{ dniFiles?: StagedDni }>,
  now: number,
): number {
  return members.filter((member) => !isDniReady(member.dniFiles, now)).length;
}

/** "Falta el DNI de 1 integrante." / "Faltan los DNI de 4 integrantes." — `null` si no falta nada. */
export function describeMembersWithoutDni(missing: number): string | null {
  if (missing <= 0) return null;
  return missing === 1
    ? 'Falta el DNI de 1 integrante.'
    : `Faltan los DNI de ${missing} integrantes.`;
}
