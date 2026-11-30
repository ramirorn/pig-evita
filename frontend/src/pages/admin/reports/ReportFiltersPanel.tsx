// ===========================================
// ReportFiltersPanel — barra de filtros global de la exportación
// ===========================================
import { useMemo } from 'react';
import { Filter, RotateCcw } from 'lucide-react';
import type { ReportFilterOptions } from '@/api/reports.api';
import type { Category, Discipline } from '@/types';
import { hasActiveReportFilters, type ReportFilters } from './reportFilters';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface ReportFiltersPanelProps {
  filters: ReportFilters;
  /** Recibe sólo los campos que cambiaron; la página los mergea sobre el estado. */
  onChange: (patch: Partial<ReportFilters>) => void;
  onReset: () => void;
  /**
   * Las listas llegan por props y no de un hook propio: la página ya consulta
   * las categorías filtradas por la disciplina elegida acá.
   */
  disciplines: Discipline[];
  categories: Category[];
  /**
   * R05 — el reporte sale recortado al alcance territorial del usuario y lo
   * declara en su primera fila. Para un rol acotado, este filtro no puede
   * ampliar nada: pedir otro departamento devuelve un archivo vacío.
   */
  mostrarFiltroDepartamento: boolean;
  /**
   * Departamentos y localidades que existen en los datos (`GET /reports/filters`).
   * Mientras llegan, las listas quedan vacías: no se puede escribir un valor libre.
   */
  opcionesTerritorio?: ReportFilterOptions;
  cargandoTerritorio?: boolean;
}

const normalizar = (texto: string) => texto.trim().toLocaleLowerCase('es');

export function ReportFiltersPanel({
  filters,
  onChange,
  onReset,
  disciplines,
  categories,
  mostrarFiltroDepartamento,
  opcionesTerritorio,
  cargandoTerritorio = false,
}: ReportFiltersPanelProps) {
  const hasActiveFilters = hasActiveReportFilters(filters);

  const opcionesDepartamento = useMemo<ComboboxOption[]>(
    () => (opcionesTerritorio?.departments ?? []).map((d) => ({ value: d, label: d })),
    [opcionesTerritorio],
  );

  // Las localidades se acotan al departamento elegido; sin departamento se
  // ofrecen todas, con el departamento al costado cuando hace falta distinguir.
  const opcionesLocalidad = useMemo<ComboboxOption[]>(() => {
    const todas = opcionesTerritorio?.localities ?? [];
    const delDepartamento = filters.department
      ? todas.filter((l) => normalizar(l.department) === normalizar(filters.department))
      : todas;
    const porNombre = new Map<string, ComboboxOption & { departamentos: Set<string> }>();
    for (const l of delDepartamento) {
      const existente = porNombre.get(l.name);
      if (existente) existente.departamentos.add(l.department);
      else porNombre.set(l.name, { value: l.name, label: l.name, departamentos: new Set([l.department]) });
    }
    return [...porNombre.values()].map(({ departamentos, ...opcion }) => ({
      ...opcion,
      hint: !filters.department && departamentos.size === 1 ? [...departamentos][0] : undefined,
    }));
  }, [opcionesTerritorio, filters.department]);

  const cambiarDepartamento = (department: string) => {
    // Si la localidad elegida no existe en el nuevo departamento, se descarta.
    const sigueValida =
      !department ||
      !filters.locality ||
      (opcionesTerritorio?.localities ?? []).some(
        (l) =>
          l.name === filters.locality && normalizar(l.department) === normalizar(department),
      );
    onChange({ department, ...(sigueValida ? {} : { locality: '' }) });
  };

  return (
    <div className="card p-5 space-y-4 bg-white border border-primary-100 shadow-sm">
      <div className="flex items-center justify-between border-b border-primary-100 pb-3">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-primary-600" />
          <h3 className="type-h3 text-primary-900">
            Filtros para Exportación
          </h3>
          {hasActiveFilters && (
            <Badge variant="secondary" className="text-xs bg-primary-100 text-primary-800">
              Filtros activos
            </Badge>
          )}
        </div>
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onReset}
            className="text-xs text-primary-500 hover:text-primary-800 gap-1 h-8 px-2"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Limpiar filtros
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-primary-700">Disciplina</label>
          <Select
            value={filters.disciplineId}
            // Cambiar de disciplina invalida la categoría elegida: las
            // categorías dependen de la disciplina.
            onValueChange={(v) => onChange({ disciplineId: v, categoryId: 'all' })}
          >
            <SelectTrigger className="w-full bg-white">
              <SelectValue placeholder="Todas las disciplinas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las disciplinas</SelectItem>
              {disciplines.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-primary-700">Categoría</label>
          <Select
            value={filters.categoryId}
            onValueChange={(v) => onChange({ categoryId: v })}
            disabled={filters.disciplineId === 'all'}
          >
            <SelectTrigger className="w-full bg-white">
              <SelectValue placeholder="Todas las categorías" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las categorías</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {mostrarFiltroDepartamento && (
          <div className="space-y-1.5">
            <label htmlFor="reporte-departamento" className="text-xs font-medium text-primary-700">
              Departamento
            </label>
            <Combobox
              id="reporte-departamento"
              value={filters.department}
              onValueChange={cambiarDepartamento}
              options={opcionesDepartamento}
              placeholder={cargandoTerritorio ? 'Cargando departamentos…' : 'Todos los departamentos'}
              emptyOptionLabel="Todos los departamentos"
              emptyText="No hay departamentos que coincidan."
              disabled={cargandoTerritorio}
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="reporte-localidad" className="text-xs font-medium text-primary-700">
            Localidad
          </label>
          <Combobox
            id="reporte-localidad"
            value={filters.locality}
            onValueChange={(locality) => onChange({ locality })}
            options={opcionesLocalidad}
            placeholder={cargandoTerritorio ? 'Cargando localidades…' : 'Todas las localidades'}
            emptyOptionLabel="Todas las localidades"
            emptyText="No hay localidades que coincidan."
            disabled={cargandoTerritorio}
          />
        </div>
      </div>
    </div>
  );
}
