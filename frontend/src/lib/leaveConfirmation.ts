// ===========================================
// Leave confirmation — the pending "leave without sending?" question
// ===========================================
//
// `useUnsavedChangesGuard` stops an in-app navigation when a form has unsent
// changes. Instead of `window.confirm`, it asks here, and the single
// `UnsavedChangesDialog` mounted in App.tsx shows the question as a modal.
//
// One pending question at most: react-router allows a single blocker per
// router, so there is never more than one guard asking at a time.
//
// Each question resolves once. A double click on "Salir" must not call
// `blocker.proceed` twice, and a question the guard dropped (blocker released,
// page unmounted) must not leave or stay on its own.

export interface SalidaPendiente {
  /** What the person loses if they leave, written by the form. */
  mensaje: string;
  /** Leave the page. Runs once; afterwards it does nothing. */
  salir: () => void;
  /** Stay on the page. Runs once; afterwards it does nothing. */
  quedarse: () => void;
}

let actual: SalidaPendiente | null = null;
const oyentes = new Set<() => void>();

function cambiar(nueva: SalidaPendiente | null): void {
  actual = nueva;
  for (const oyente of oyentes) oyente();
}

/**
 * Opens the question. Returns a function that drops it without leaving or
 * staying (for when the guard no longer needs an answer).
 */
export function pedirConfirmacionDeSalida({
  mensaje,
  alSalir,
  alQuedarse,
}: {
  mensaje: string;
  alSalir: () => void;
  alQuedarse: () => void;
}): () => void {
  let resuelta = false;

  const cerrar = () => {
    resuelta = true;
    // A newer question may have replaced this one: only close our own.
    if (actual === salida) cambiar(null);
  };

  const resolver = (accion: () => void) => () => {
    if (resuelta) return;
    cerrar();
    accion();
  };

  const salida: SalidaPendiente = {
    mensaje,
    salir: resolver(alSalir),
    quedarse: resolver(alQuedarse),
  };

  cambiar(salida);
  return cerrar;
}

/** The pending question, or `null`. Stable reference while it is open. */
export function leerSalidaPendiente(): SalidaPendiente | null {
  return actual;
}

export function suscribirSalidaPendiente(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}
