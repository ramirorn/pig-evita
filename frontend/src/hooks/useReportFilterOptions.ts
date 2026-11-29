// ===========================================
// React Query — opciones de los filtros de reportes
// ===========================================
import { useQuery } from '@tanstack/react-query';
import { reportsApi } from '@/api/reports.api';
import { STALE_TIME } from '@/lib/queryClient';
import { useQueryScope } from './useQueryScope';

/**
 * Claves de cache namespaceadas por usuario: la lista depende del alcance
 * territorial de quien la pide (un delegado sólo ve su departamento).
 */
export const REPORT_FILTER_KEYS = {
  options: (userId: string) => ['reports', userId, 'filter-options'] as const,
};

/**
 * Departamentos y localidades que existen en el padrón, para los filtros de
 * exportación. Cambian poco: se cargan una vez y se refrescan cada 2 minutos.
 */
export function useReportFilterOptions() {
  const scope = useQueryScope();

  return useQuery({
    queryKey: REPORT_FILTER_KEYS.options(scope),
    queryFn: () => reportsApi.filterOptions(),
    staleTime: STALE_TIME.OPERATIONAL,
  });
}
