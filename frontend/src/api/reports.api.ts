// ===========================================
// Reports API
// ===========================================
import apiClient from './client';

export type ReportFormat = 'csv' | 'xlsx';

export interface ParticipantReportFilters {
  disciplineId?: string;
  categoryId?: string;
  locality?: string;
  department?: string;
}

export interface TeamReportFilters {
  disciplineId?: string;
  categoryId?: string;
  locality?: string;
  department?: string;
}

/** Departamentos y localidades que existen en los datos (`GET /reports/filters`). */
export interface ReportFilterOptions {
  departments: string[];
  localities: { name: string; department: string }[];
}

export const reportsApi = {
  /** Opciones de los filtros de exportación: sólo valores presentes en los datos. */
  async filterOptions(): Promise<ReportFilterOptions> {
    const { data } = await apiClient.get<ReportFilterOptions>('/reports/filters');
    return {
      departments: Array.isArray(data?.departments) ? data.departments : [],
      localities: Array.isArray(data?.localities) ? data.localities : [],
    };
  },

  /** Export participants CSV or Excel */
  async exportParticipants(
    filters?: ParticipantReportFilters,
    format: ReportFormat = 'csv'
  ): Promise<Blob> {
    const { data } = await apiClient.get('/reports/participants', {
      params: { ...filters, format },
      responseType: 'blob',
    });
    return data as Blob;
  },

  /** Export inscriptions CSV or Excel */
  async exportInscriptions(
    filters?: { disciplineId?: string; categoryId?: string; status?: string },
    format: ReportFormat = 'csv'
  ): Promise<Blob> {
    const { data } = await apiClient.get('/reports/inscriptions', {
      params: { ...filters, format },
      responseType: 'blob',
    });
    return data as Blob;
  },

  /** Export teams CSV or Excel */
  async exportTeams(
    filters?: TeamReportFilters,
    format: ReportFormat = 'csv'
  ): Promise<Blob> {
    const { data } = await apiClient.get('/reports/teams', {
      params: { ...filters, format },
      responseType: 'blob',
    });
    return data as Blob;
  },

  /** Export results CSV or Excel */
  async exportResults(competitionId?: string, format: ReportFormat = 'csv'): Promise<Blob> {
    const { data } = await apiClient.get('/reports/results', {
      params: { competitionId: competitionId || undefined, format },
      responseType: 'blob',
    });
    return data as Blob;
  },
};

/** Helper: trigger browser file download */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
