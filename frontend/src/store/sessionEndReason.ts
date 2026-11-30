// ===========================================
// Motivo del fin de sesión — para decírselo al usuario en el login
// ===========================================
//
// Cuando la sesión termina sin que el usuario lo pida, la pantalla de login
// tiene que explicar por qué, en lenguaje llano y sin exponer detalles
// internos (códigos, tokens, mensajes del backend).
//
// El motivo viaja por `sessionStorage` y no por el estado de React ni por el
// router: `handleSessionExpired` redirige con `window.location.href`, que
// recarga la página y se lleva cualquier estado en memoria. No es un secreto:
// es una etiqueta de tres valores y, si la sesión terminó dentro del panel, la
// pantalla donde estaba la persona, para devolverla ahí después de entrar.

export type SessionEndReason = 'expired' | 'revoked' | 'network';

const CLAVE = 'evita_motivo_fin_sesion';

/** Pasado este tiempo el aviso ya no es noticia y se descarta. */
const VIGENCIA_MS = 10 * 60 * 1000;

export const SESSION_END_MESSAGES: Record<SessionEndReason, string> = {
  expired: 'Tu sesión venció. Iniciá sesión de nuevo y te llevamos a donde estabas.',
  revoked: 'Cerramos tu sesión por seguridad porque se usó desde otro lugar.',
  network:
    'No pudimos verificar tu sesión por un problema de conexión; probá de nuevo.',
};

function esMotivo(valor: unknown): valor is SessionEndReason {
  return valor === 'expired' || valor === 'revoked' || valor === 'network';
}

/**
 * ¿Es una pantalla del panel a la que tiene sentido volver? Sólo rutas propias
 * (`/admin/...`, nunca `//otro-sitio`) y nunca el login mismo.
 */
function esRutaDelPanel(valor: unknown): valor is string {
  return (
    typeof valor === 'string' &&
    /^\/admin\/[\w\-/]*$/.test(valor) &&
    !valor.startsWith('/admin/login')
  );
}

/** Pantalla actual, si es una del panel. */
function rutaActualDelPanel(): string | undefined {
  try {
    const actual = window.location.pathname;
    return esRutaDelPanel(actual) ? actual : undefined;
  } catch {
    return undefined;
  }
}

export function recordSessionEnd(reason: SessionEndReason): void {
  try {
    sessionStorage.setItem(
      CLAVE,
      JSON.stringify({ reason, at: Date.now(), from: rutaActualDelPanel() }),
    );
  } catch {
    // Storage inaccesible: el login se muestra sin aviso, no se rompe nada.
  }
}

/** Registro vigente (menos de 10 minutos), o null. */
function leerVigente(): { reason: SessionEndReason; from?: unknown } | null {
  try {
    const crudo = sessionStorage.getItem(CLAVE);
    if (!crudo) return null;
    const dato = JSON.parse(crudo) as { reason?: unknown; at?: unknown; from?: unknown };
    if (!esMotivo(dato.reason) || typeof dato.at !== 'number') return null;
    if (Date.now() - dato.at > VIGENCIA_MS) return null;
    return { reason: dato.reason, from: dato.from };
  } catch {
    return null;
  }
}

/** Lee el motivo vigente sin borrarlo (seguro ante el doble render de StrictMode). */
export function peekSessionEnd(): SessionEndReason | null {
  return leerVigente()?.reason ?? null;
}

/** Pantalla del panel donde estaba la persona cuando se cerró la sesión. */
export function peekSessionReturnPath(): string | null {
  const from = leerVigente()?.from;
  return esRutaDelPanel(from) ? from : null;
}

export function clearSessionEnd(): void {
  try {
    sessionStorage.removeItem(CLAVE);
  } catch {
    // Nada que borrar.
  }
}
