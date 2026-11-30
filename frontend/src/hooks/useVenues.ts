// ===========================================
// React Query Hooks — Venues
// ===========================================
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  venuesApi, 
  type VenueFilters, 
  type CreateVenuePayload,
  type UpdateVenuePayload,
  type UploadVenueImageOptions,
} from '@/api/venues.api';
import type { Venue } from '@/types';
import { STALE_TIME } from '@/lib/queryClient';
import { fetchAllPages } from '@/lib/fetchAllPages';
import { getFriendlyError } from '@/lib/utils';
import { toast } from 'sonner';
import { COMPETITION_KEYS } from '@/hooks/useCompetitions';
import { CALENDAR_KEYS } from '@/hooks/useCalendar';
import { RESULT_KEYS } from '@/hooks/useResults';

/**
 * Qué más muestra datos de una sede además de `VENUE_KEYS`: los partidos de las
 * competencias y de los resultados (nombre y localidad de la sede, chip de
 * localidad) y el calendario (eventos que apuntan a la sede por `venueId`).
 * Sin esto, renombrar, desactivar o cambiar la foto de una sede dejaba el resto
 * de las pantallas con la copia vieja hasta que venciera su `staleTime`.
 */
function invalidateVenueDependents(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: COMPETITION_KEYS.all });
  void queryClient.invalidateQueries({ queryKey: RESULT_KEYS.all });
  void queryClient.invalidateQueries({ queryKey: CALENDAR_KEYS.all });
}

export const VENUE_KEYS = {
  all: ['venues'] as const,
  lists: () => [...VENUE_KEYS.all, 'list'] as const,
  list: (filters?: VenueFilters) => [...VENUE_KEYS.lists(), { filters }] as const,
  listAll: (filters: VenueFilters) => [...VENUE_KEYS.lists(), 'all', filters] as const,
  details: () => [...VENUE_KEYS.all, 'detail'] as const,
  detail: (id: string) => [...VENUE_KEYS.details(), id] as const,
};

export function useVenues(filters?: VenueFilters) {
  return useQuery({
    queryKey: VENUE_KEYS.list(filters),
    queryFn: () => venuesApi.findAll(filters),
    staleTime: STALE_TIME.CATALOG,
  });
}

/**
 * Todas las sedes que matchean el filtro, recorriendo la paginación hasta el
 * final.
 *
 * Cierra el mismo bug que `useAllDisciplines` (R29/S06/S13): la página pública
 * de sedes llamaba a `useVenues({ isActive: true })` sin `limit`, o sea las 20
 * del default del backend, y encima derivaba de ahí el chip contador y —desde
 * U08— las opciones del filtro por departamento. Con 21 sedes la última no
 * existía para la pantalla y nada lo indicaba. Devuelve el arreglo directo
 * porque no queda paginación de la que hablar.
 */
export function useAllVenues(filters: VenueFilters = {}) {
  return useQuery({
    queryKey: VENUE_KEYS.listAll(filters),
    queryFn: () =>
      fetchAllPages((page, limit) => venuesApi.findAll({ ...filters, page, limit })),
    staleTime: STALE_TIME.CATALOG,
  });
}

export function useVenue(id: string) {
  return useQuery({
    queryKey: VENUE_KEYS.detail(id),
    queryFn: () => venuesApi.findOne(id),
    enabled: !!id,
    staleTime: STALE_TIME.CATALOG,
  });
}

export function useCreateVenue() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateVenuePayload) => venuesApi.create(payload),
    onSuccess: () => {
      toast.success('Sede creada exitosamente');
      queryClient.invalidateQueries({ queryKey: VENUE_KEYS.lists() });
    },
    onError: (error: unknown) => {
      toast.error(getFriendlyError(error, 'Error al crear la sede'));
    },
  });
}

export function useUpdateVenue() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateVenuePayload }) => 
      venuesApi.update(id, payload),
    onSuccess: (_, variables) => {
      toast.success('Sede actualizada exitosamente');
      queryClient.invalidateQueries({ queryKey: VENUE_KEYS.lists() });
      queryClient.invalidateQueries({ queryKey: VENUE_KEYS.detail(variables.id) });
      invalidateVenueDependents(queryClient);
    },
    onError: (error: unknown) => {
      toast.error(getFriendlyError(error, 'Error al actualizar la sede'));
    },
  });
}

export function useDeleteVenue() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => venuesApi.delete(id),
    onSuccess: () => {
      toast.success('Sede eliminada exitosamente');
      queryClient.invalidateQueries({ queryKey: VENUE_KEYS.lists() });
      invalidateVenueDependents(queryClient);
    },
    onError: (error: unknown) => {
      toast.error(getFriendlyError(error, 'Error al eliminar la sede'));
    },
  });
}

/**
 * La sede cambió (foto nueva o quitada): se deja la respuesta en el detalle
 * —así el panel la muestra sin esperar un refetch— y se invalidan las listas,
 * que son las que pintan la miniatura del panel y la portada pública.
 */
function syncVenue(queryClient: ReturnType<typeof useQueryClient>, venue: Venue) {
  queryClient.setQueryData(VENUE_KEYS.detail(venue.id), venue);
  void queryClient.invalidateQueries({ queryKey: VENUE_KEYS.lists() });
  invalidateVenueDependents(queryClient);
}

/**
 * Sube o reemplaza la foto de la sede.
 *
 * Sin toast de error: el uploader explica cada falla en línea (pesada, no es
 * imagen, red, conflicto) con qué hacer, y un toast genérico encima diría lo
 * mismo peor.
 */
export function useUploadVenueImage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, file, options }: { id: string; file: File; options?: UploadVenueImageOptions }) =>
      venuesApi.uploadImage(id, file, options),
    onSuccess: (venue) => {
      syncVenue(queryClient, venue);
      toast.success('Foto de la sede actualizada');
    },
  });
}

export function useDeleteVenueImage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => venuesApi.deleteImage(id),
    onSuccess: (venue) => {
      syncVenue(queryClient, venue);
      toast.success('Foto quitada');
    },
    onError: (error: unknown) => {
      toast.error(getFriendlyError(error, 'No se pudo quitar la foto. Probá de nuevo en un rato.'));
    },
  });
}
