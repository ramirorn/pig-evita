// Punto de entrada del chequeo del borrador de la inscripción individual
// (scripts/check-individual-draft.mjs). Sólo reexporta el código real: toda la
// lógica de aserción vive en el .mjs.
export {
  leerBorradorIndividual,
  guardarBorradorIndividual,
  borrarBorradorIndividual,
  fijarDuenioBorradorIndividual,
  cerrarSesionBorradorIndividual,
  restaurarBorradorIndividual,
  hayDatosCargados,
} from '@/pages/public/inscription/individualDraft';
export {
  guardarBorradorPlantel,
  leerBorradorPlantel,
  fijarDuenioBorradorPlantel,
} from '@/pages/admin/inscription/rosterDraft';
export { Sex } from '@/types';
