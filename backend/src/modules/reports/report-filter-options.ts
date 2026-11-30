// ===========================================
// Opciones de los filtros de exportación
// ===========================================
//
// Los filtros de departamento y localidad de la pantalla de reportes ofrecen
// sólo lo que existe en los datos: los valores distintos de participantes y de
// equipos, recortados al alcance territorial de quien pregunta (un delegado
// nunca ve departamentos ajenos). Se ordenan con la colación del castellano.
// ===========================================

import type { Alcance } from '../../common/scope';
import type { ReportContext } from './definitions/report-context';

export interface OpcionesFiltrosReporte {
  departments: string[];
  localities: { name: string; department: string }[];
}

const COLACION = new Intl.Collator('es', { sensitivity: 'base' });

const clave = (texto: string) => texto.trim().toLocaleLowerCase('es');

export async function opcionesFiltrosReporte(
  { prisma, scope }: ReportContext,
  alcance: Alcance,
): Promise<OpcionesFiltrosReporte> {
  const [participantes, equipos] = await Promise.all([
    prisma.participant.findMany({
      where: scope.whereParticipant(alcance),
      distinct: ['department', 'locality'],
      select: { department: true, locality: true },
    }),
    prisma.team.findMany({
      where: scope.whereTeam(alcance),
      distinct: ['department', 'locality'],
      select: { department: true, locality: true },
    }),
  ]);

  const departamentos = new Map<string, string>();
  const localidades = new Map<string, { name: string; department: string }>();

  for (const fila of [...participantes, ...equipos]) {
    const departamento = (fila.department ?? '').trim();
    const localidad = (fila.locality ?? '').trim();
    if (departamento && !departamentos.has(clave(departamento))) {
      departamentos.set(clave(departamento), departamento);
    }
    if (localidad) {
      const id = `${clave(departamento)}|${clave(localidad)}`;
      if (!localidades.has(id)) {
        localidades.set(id, { name: localidad, department: departamento });
      }
    }
  }

  return {
    departments: [...departamentos.values()].sort(COLACION.compare),
    localities: [...localidades.values()].sort(
      (a, b) =>
        COLACION.compare(a.name, b.name) ||
        COLACION.compare(a.department, b.department),
    ),
  };
}

/**
 * Filtro de texto exacto (sin distinguir mayúsculas) para departamento y
 * localidad: coincide con lo que ofrece la lista, no con "contiene".
 */
export function igualSinMayusculas(valor: string) {
  return { equals: valor.trim(), mode: 'insensitive' as const };
}
