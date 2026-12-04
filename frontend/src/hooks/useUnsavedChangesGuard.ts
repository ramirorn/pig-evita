// ===========================================
// useUnsavedChangesGuard — avisar antes de salir de un formulario sin enviar
// ===========================================
//
// Dos salidas distintas, dos mecanismos:
//
//   · **Dentro de la app** (menú lateral, un link, el botón atrás): `useBlocker`
//     de react-router frena la navegación y se pregunta con un modal de la
//     plataforma (`UnsavedChangesDialog`, montado una sola vez en App.tsx),
//     a través de `lib/leaveConfirmation.ts`.
//   · **Fuera de la app** (cerrar la pestaña, F5, escribir otra URL):
//     `beforeunload`. El navegador muestra su propio cartel; el texto no se
//     puede elegir.
//
// ⚠️ react-router admite **un solo blocker por router** (avisa por consola y
// usa el último). Por eso, cuando un formulario vive adentro de otro que ya
// tiene su guardia —la rama individual adentro del asistente de inscripción
// del delegado—, el de adentro no llama a este hook: informa sus cambios con
// `useReportUnsavedChanges` y la guardia de afuera los tiene en cuenta.
//
// No avisa cuando la sesión venció: `api/client.ts` saca al usuario al login
// con un `window.location.href` y ahí el cartel del navegador sólo confundiría
// (lo cargado ya quedó en el borrador, que no se borra al vencer la sesión).
import { useCallback, useEffect, useId, useRef, useSyncExternalStore } from 'react';
import { useBlocker, type BlockerFunction } from 'react-router';
import { onSessionExpired } from '@/api/client';
import { pedirConfirmacionDeSalida } from '@/lib/leaveConfirmation';

interface AvisoDeSalida {
  /** `true` mientras haya algo cargado que todavía no se envió. */
  when: boolean;
  /** Qué pasa si sale, dicho para alguien que no es técnico. */
  message: string;
}

// -------------------------------------------------
// Formularios anidados que informan sus cambios
// -------------------------------------------------

const anidados = new Map<string, AvisoDeSalida>();
const oyentes = new Set<() => void>();
/** El primer anidado con cambios, o `null`. Referencia estable entre cambios. */
let anidadoActivo: AvisoDeSalida | null = null;

function recalcular(): void {
  anidadoActivo = [...anidados.values()].find((aviso) => aviso.when) ?? null;
  for (const oyente of oyentes) oyente();
}

function suscribir(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

const leerAnidado = () => anidadoActivo;
const sinAnidado = () => null;

/**
 * Para un formulario que vive **adentro** de una pantalla que ya llama a
 * `useUnsavedChangesGuard`: informa si tiene cambios sin enviar y con qué
 * mensaje, y la guardia de la pantalla avisa por él.
 */
export function useReportUnsavedChanges({ when, message }: AvisoDeSalida): void {
  const id = useId();
  useEffect(() => {
    anidados.set(id, { when, message });
    recalcular();
    return () => {
      anidados.delete(id);
      recalcular();
    };
  }, [id, when, message]);
}

// -------------------------------------------------
// La guardia
// -------------------------------------------------

/**
 * Mientras `when` sea `true` (o algún formulario anidado informe cambios),
 * pide confirmación antes de salir de la pantalla y activa el cartel del
 * navegador al cerrar la pestaña. Con `when` en `false` no hace nada: después
 * de un envío exitoso el formulario tiene que dejar salir sin preguntar.
 *
 * Cambiar sólo los parámetros de la URL (`?pagina=2`) no cuenta como salir.
 */
export function useUnsavedChangesGuard({ when, message }: AvisoDeSalida): void {
  const anidado = useSyncExternalStore(suscribir, leerAnidado, sinAnidado);
  const activo = when || Boolean(anidado?.when);
  // Si el de adentro tiene cambios, su mensaje es el que describe lo que se pierde.
  const mensaje = anidado?.when ? anidado.message : message;

  const debeBloquear = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation }) =>
      activo && currentLocation.pathname !== nextLocation.pathname,
    [activo],
  );
  const blocker = useBlocker(debeBloquear);

  // La pregunta la muestra `UnsavedChangesDialog` (montado en App.tsx). Si el
  // bloqueo se suelta por otro lado (se enviaron los cambios, se desmontó la
  // pantalla), el cleanup cierra el modal sin salir ni quedarse.
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    return pedirConfirmacionDeSalida({
      mensaje,
      // Igual que `unstable_usePrompt`: se deja salir en el próximo tick, ya
      // fuera del ciclo en que el router informó el bloqueo.
      alSalir: () => setTimeout(blocker.proceed, 0),
      alQuedarse: () => blocker.reset(),
    });
  }, [blocker, mensaje]);

  // Si los cambios se enviaron mientras la navegación esperaba, se suelta.
  useEffect(() => {
    if (blocker.state === 'blocked' && !activo) blocker.reset();
  }, [blocker, activo]);

  const sesionVencida = useRef(false);
  useEffect(
    () =>
      onSessionExpired(() => {
        sesionVencida.current = true;
      }),
    [],
  );

  useEffect(() => {
    if (!activo) return;
    const alSalir = (evento: BeforeUnloadEvent) => {
      if (sesionVencida.current) return;
      evento.preventDefault();
      // Los navegadores viejos sólo muestran el cartel si se asigna esto.
      evento.returnValue = '';
    };
    window.addEventListener('beforeunload', alSalir);
    return () => window.removeEventListener('beforeunload', alSalir);
  }, [activo]);
}
