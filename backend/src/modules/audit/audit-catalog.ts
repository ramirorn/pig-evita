// ===========================================
// Catálogo de acciones y entidades auditadas
// ===========================================
//
// Sin imports a propósito: el chequeo del frontend (`npm run check:audit`) lo
// bundlea tal cual para comparar contra sus etiquetas en castellano.
//
// Qué se escribe en `AuditLog.action`:
//   - los valores del enum `AuditAction` (common/constants);
//   - las acciones propias de las lecturas auditadas (`@Audit({ lectura: true })`)
//     y de las exportaciones, que no están en el enum.
//
// Qué se escribe en `AuditLog.entity`: el primer segmento de la URL (el nombre
// del controller) o un nombre puesto a mano (`User`, `Route`, `team_members`).
//
// `audit-catalog.spec.ts` recorre el código y falla si aparece una acción o una
// entidad que no está acá, y si falta su etiqueta en castellano del frontend.
// ===========================================

/** Acciones que no son del enum `AuditAction`. */
export const ACCIONES_AUDITADAS_EXTRA = [
  'READ',
  'READ_DOCUMENTS',
  'READ_METRICS',
  'EXPORT_REPORT',
] as const;

/** Entidades que se guardan: nombres de controller y nombres a mano. */
export const ENTIDADES_AUDITADAS = [
  'audit',
  'auth',
  'calendar',
  'categories',
  'competitions',
  'dashboard',
  'disciplines',
  'documents',
  'health',
  'inscriptions',
  'localities',
  'metrics',
  'news',
  'participants',
  'reports',
  'results',
  'stats',
  'survey',
  'teams',
  'team_members',
  'users',
  'venues',
  'zones',
  'unknown',
  'User',
  'Route',
] as const;
