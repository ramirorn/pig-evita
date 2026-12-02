// ===========================================
// useVenueForm — estado y envío del formulario de sedes
// ===========================================
import { useEffect } from 'react';
import { useForm, type SubmitHandler, type UseFormReturn } from 'react-hook-form';
import type { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { venueSchema, type VenueFormValues } from '@/schemas';
import type { Venue } from '@/types';
import { useCreateVenue, useUpdateVenue } from '@/hooks/useVenues';
import { logError } from '@/lib/logger';

/** Lo que el form maneja antes de validar (el schema tiene `.default()`/`.transform()`). */
type VenueFormInput = z.input<typeof venueSchema>;

/**
 * Tipo del objeto de RHF que se pasa a las secciones de campos como un único
 * prop `form`, igual que en el formulario de eventos: las secciones usan
 * `control` y podrían necesitar `watch`, y enumerar cada pedazo como prop
 * suelto haría crecer la lista con cada campo nuevo.
 */
export type VenueFormApi = UseFormReturn<VenueFormInput, unknown, VenueFormValues>;

/** Valores iniciales del form a partir de la sede que se está editando (o vacío). */
function buildDefaultValues(initialData?: Venue): VenueFormValues {
  return {
    name: initialData?.name || '',
    address: initialData?.address || '',
    // En alta se propone la capital; en edición se respeta el valor guardado tal cual.
    department: initialData ? initialData.department : 'Formosa',
    locality: initialData?.locality || '',
    capacity: initialData?.capacity ?? undefined,
    latitude: initialData?.latitude ?? undefined,
    longitude: initialData?.longitude ?? undefined,
    mapsUrl: initialData?.mapsUrl ?? '',
    isActive: initialData?.isActive ?? true,
  };
}

/** Descarta el valor si el input numérico quedó vacío o con un `NaN`. */
function numeroOUndefined(valor: number | undefined | null): number | undefined {
  return valor !== undefined && valor !== null && !isNaN(valor) ? Number(valor) : undefined;
}

interface UseVenueFormOptions {
  initialData?: Venue;
  /** Recibe la sede tal como quedó (en el alta, con su `id` nuevo). */
  onSuccess?: (venue: Venue) => void;
}

/**
 * Concentra lo que el formulario de sedes *hace*: valores por defecto,
 * resincronización al cambiar de sede y la limpieza de los campos numéricos
 * opcionales antes de mandarlos. Los componentes de campos quedan declarativos.
 */
export function useVenueForm({ initialData, onSuccess }: UseVenueFormOptions) {
  const createMutation = useCreateVenue();
  const updateMutation = useUpdateVenue();

  const form = useForm<VenueFormInput, unknown, VenueFormValues>({
    // Entrada y salida de Zod difieren (`.default()`, `.transform()`): se
    // tipan las dos con los tres genéricos de `useForm`, sin cast (M1).
    resolver: zodResolver(venueSchema),
    defaultValues: buildDefaultValues(initialData),
  });

  useEffect(() => {
    if (initialData) {
      form.reset(buildDefaultValues(initialData));
    }
  }, [initialData, form]);

  const submit: SubmitHandler<VenueFormValues> = async (values) => {
    try {
      const payload = {
        name: values.name.trim(),
        address: values.address.trim(),
        department: values.department.trim(),
        locality: values.locality.trim(),
        capacity: numeroOUndefined(values.capacity),
        latitude: numeroOUndefined(values.latitude),
        longitude: numeroOUndefined(values.longitude),
        // Empty means "no link": it travels as null so an edit removes it.
        mapsUrl: values.mapsUrl?.trim() || null,
      };

      // F-37: `isActive` sólo viaja en la edición. El alta nace activa y
      // `CreateVenueDto` no declaraba el campo, así que el POST respondía 400.
      const saved = initialData
        ? await updateMutation.mutateAsync({
            id: initialData.id,
            // En la edición un campo vacío viaja como `null` para borrarlo;
            // `undefined` se omitiría del JSON y el valor viejo quedaría.
            payload: {
              ...payload,
              capacity: payload.capacity ?? null,
              latitude: payload.latitude ?? null,
              longitude: payload.longitude ?? null,
              isActive: values.isActive,
            },
          })
        : await createMutation.mutateAsync(payload);
      onSuccess?.(saved);
    } catch (error) {
      logError('VenueForm.onSubmit', error);
    }
  };

  return {
    form,
    submit,
    isPending: createMutation.isPending || updateMutation.isPending,
    isEditing: Boolean(initialData),
  };
}
