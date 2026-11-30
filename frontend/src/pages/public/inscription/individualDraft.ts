// ===========================================
// individualDraft — la inscripción individual a medio cargar, en `localStorage`
// ===========================================
//
// Por qué existe: el delegado carga los datos de la persona, sube el DNI
// (frente y dorso) y acepta el reglamento. Si un F5, un 500, un clic en el menú
// lateral o una sesión vencida se lleva todo eso, hay que volver a pedirle los
// datos a la familia y volver a sacar las fotos.
//
// Sigue **el mismo molde que `pages/admin/inscription/rosterDraft.ts`**, por las
// mismas razones:
//
//   · El acceso a `localStorage` pasa por `lib/storage.ts`, que traga la
//     excepción (ventana privada, disco lleno): un formulario que se rompe por
//     no poder guardar un borrador es peor que uno que no guarda borradores.
//   · Son datos personales —muchas veces de un menor—, así que el borrador es
//     **de quien lo cargó** (VULN-18): guarda el id del usuario (`duenio`), sólo
//     se lee con esa sesión, se borra cuando entra otro usuario y al cerrar
//     sesión (`auth.store.tsx` llama a `fijarDuenioBorradorIndividual` y a
//     `cerrarSesionBorradorIndividual` junto a las del plantel), y vive 12
//     horas, no días.
//   · No guarda nada más que el estado que ya tiene el asistente: los datos del
//     formulario, el paso, si aceptó el reglamento y los **tokens** del DNI
//     subido por staging (opacos, vencen a las 2 h y sólo valen para este
//     usuario). Nunca el archivo ni un token de sesión.
//
// Usa otra clave que el plantel: los dos borradores conviven sin pisarse.
import { z } from 'zod';
import { Sex } from '@/types';
import { borrarCrudo, escribirCrudo, leerCrudo } from '@/lib/storage';
import { expiredSides, type StagedDni, type StagedSide } from '@/lib/documents/dniStaging';
import type { InscriptionFormData } from './StepPersonalData';

const CLAVE_BORRADOR = 'evita_inscripcion_individual_borrador_v1';
const CONTEXTO = 'individualDraft';

/** Misma vida que el borrador del plantel: una jornada de carga, no días. */
const HORAS_DE_VIDA = 12;

/** Usuario logueado, según `auth.store.tsx`; sin sesión no hay borrador. */
let duenioActual: string | null = null;

/** Pasos que se guardan: el 4 es la credencial, ya no hay nada que perder. */
export type PasoGuardable = 1 | 2 | 3;

/** Mismo contrato que `StagedFileRef` (`lib/documents/dniStaging.ts`). */
const archivoSubidoSchema = z.object({
  token: z.string().min(1),
  originalName: z.string(),
  fileSize: z.number(),
  expiresAt: z.string(),
});

/**
 * Forma **estructural**, a propósito más laxa que `participantSchema`: si
 * mañana se endurece una regla de negocio, lo guardado ayer tiene que volver y
 * que el delegado corrija el campo, no desaparecer. Las reglas reales se
 * revalidan igual al avanzar de paso y en el backend.
 */
const formularioGuardadoSchema = z.object({
  dni: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  birthDate: z.string(),
  sex: z.nativeEnum(Sex),
  phone: z.string(),
  email: z.string(),
  department: z.string(),
  locality: z.string(),
  address: z.string(),
  disciplineId: z.string(),
  categoryId: z.string(),
});

const borradorIndividualSchema = z.object({
  /** Id del usuario que lo cargó: sólo esa sesión lo lee. */
  duenio: z.string().min(1),
  formData: formularioGuardadoSchema,
  step: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  termsAccepted: z.boolean(),
  dni: z.object({
    frente: archivoSubidoSchema.optional(),
    dorso: archivoSubidoSchema.optional(),
  }),
  guardadoEn: z.string(),
});

export type BorradorIndividual = z.infer<typeof borradorIndividualSchema>;

/** Lo que el asistente tiene en memoria y se guarda tal cual. */
export interface DatosBorradorIndividual {
  formData: InscriptionFormData;
  step: PasoGuardable;
  termsAccepted: boolean;
  dni: StagedDni;
}

function estaVencido(guardadoEn: string, ahora: Date): boolean {
  const fecha = new Date(guardadoEn);
  if (Number.isNaN(fecha.getTime())) return true;
  const horas = (ahora.getTime() - fecha.getTime()) / 3_600_000;
  return horas > HORAS_DE_VIDA;
}

// ===========================================
// Dueño
// ===========================================

/**
 * Avisa quién está logueado (o `null` sin sesión). Si el borrador guardado es
 * de **otro** usuario, se borra: en una PC compartida, el que entra después no
 * hereda los datos del anterior.
 */
export function fijarDuenioBorradorIndividual(userId: string | null): void {
  if (userId) {
    const guardado = leerCrudo(CLAVE_BORRADOR, CONTEXTO) as { duenio?: unknown } | null;
    if (guardado && guardado.duenio !== userId) {
      borrarCrudo(CLAVE_BORRADOR, CONTEXTO);
    }
  }
  duenioActual = userId;
}

/** Cierre de sesión explícito: el borrador se borra y deja de haber dueño. */
export function cerrarSesionBorradorIndividual(): void {
  borrarBorradorIndividual();
  duenioActual = null;
}

// ===========================================
// Borrador
// ===========================================

/**
 * La inscripción a medio cargar que quedó de la última vez, si sigue vigente y
 * es de este usuario. Se parsea con Zod y no se castea: lo que hay en el
 * storage lo pudo escribir otra versión del formulario, o alguien a mano.
 */
export function leerBorradorIndividual(ahora = new Date()): BorradorIndividual | null {
  if (!duenioActual) return null;
  const parseado = borradorIndividualSchema.safeParse(leerCrudo(CLAVE_BORRADOR, CONTEXTO));
  if (!parseado.success) return null;
  if (parseado.data.duenio !== duenioActual) return null;
  if (estaVencido(parseado.data.guardadoEn, ahora)) return null;
  return parseado.data;
}

/**
 * Deja la inscripción guardada. Devuelve `false` si el storage no dejó escribir
 * (o si no hay sesión a la que atarla), para poder avisar que esta vez no hay
 * red de contención.
 */
export function guardarBorradorIndividual(
  datos: DatosBorradorIndividual,
  ahora = new Date(),
): boolean {
  if (!duenioActual) return false;
  return escribirCrudo(
    CLAVE_BORRADOR,
    {
      duenio: duenioActual,
      formData: datos.formData,
      step: datos.step,
      termsAccepted: datos.termsAccepted,
      dni: datos.dni,
      guardadoEn: ahora.toISOString(),
    } satisfies BorradorIndividual,
    CONTEXTO,
  );
}

/**
 * Se llama cuando el servidor **confirmó** la inscripción, cuando el delegado
 * descarta el borrador a mano o cuando el formulario volvió a quedar vacío.
 * Nunca en el `catch` de un envío fallido: ahí lo cargado es justo lo que hay
 * que conservar.
 */
export function borrarBorradorIndividual(): void {
  borrarCrudo(CLAVE_BORRADOR, CONTEXTO);
}

// ===========================================
// Restaurar
// ===========================================

export interface RestauracionIndividual {
  formData: InscriptionFormData;
  step: PasoGuardable;
  termsAccepted: boolean;
  dni: StagedDni;
  /** Caras del DNI que estaban subidas y vencieron mientras esperaba. */
  dniVencido: StagedSide[];
}

/**
 * Arma el estado inicial del asistente a partir del borrador.
 *
 * Con una disciplina ya elegida afuera (`preselection`) que **no es la del
 * borrador** —el delegado volvió a "Cambiar disciplina o categoría"—, vuelven
 * los datos de la persona y su DNI, pero con la disciplina nueva, desde el
 * paso 1 (la compatibilidad de edad y sexo hay que revisarla de nuevo) y sin
 * el reglamento aceptado.
 *
 * Los tokens vencidos **se conservan**: así la sección del DNI los muestra
 * como "venció, subilo de nuevo" en vez de como si nunca se hubieran subido.
 */
export function restaurarBorradorIndividual(
  borrador: BorradorIndividual,
  preselection: { disciplineId: string; categoryId: string } | undefined,
  now: number,
): RestauracionIndividual {
  const mismaSeleccion =
    !preselection ||
    (borrador.formData.disciplineId === preselection.disciplineId &&
      borrador.formData.categoryId === preselection.categoryId);

  return {
    formData: preselection ? { ...borrador.formData, ...preselection } : borrador.formData,
    step: mismaSeleccion ? borrador.step : 1,
    termsAccepted: mismaSeleccion ? borrador.termsAccepted : false,
    dni: borrador.dni,
    dniVencido: expiredSides(borrador.dni, now),
  };
}

/**
 * ¿Hay algo cargado que se perdería? Decide si vale la pena guardar un
 * borrador y si hay que avisar antes de salir. El formulario recién abierto
 * (con sus valores por defecto) no cuenta.
 */
export function hayDatosCargados(
  datos: Pick<DatosBorradorIndividual, 'formData' | 'termsAccepted' | 'dni'>,
  inicial: InscriptionFormData,
): boolean {
  if (datos.termsAccepted) return true;
  if (datos.dni.frente || datos.dni.dorso) return true;
  const campos = Object.keys(inicial) as (keyof InscriptionFormData)[];
  return campos.some((campo) => datos.formData[campo] !== inicial[campo]);
}
