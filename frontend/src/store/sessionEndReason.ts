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
// es una etiqueta de tres valores.

export type SessionEndReason = 'expired' | 'revoked' | 'network';

const CLAVE = 'evita_motivo_fin_sesion';

/** Pasado este tiempo el aviso ya no es noticia y se descarta. */
const VIGENCIA_MS = 10 * 60 * 1000;

export const SESSION_END_MESSAGES: Record<SessionEndReason, string> = {
  expired: 'Tu sesión venció. Iniciá sesión de nuevo.',
  revoked: 'Cerramos tu sesión por seguridad porque se usó desde otro lugar.',
  network:
    'No pudimos verificar tu sesión por un problema de conexión; probá de nuevo.',
};

function esMotivo(valor: unknown): valor is SessionEndReason {
  return valor === 'expired' || valor === 'revoked' || valor === 'network';
}

export function recordSessionEnd(reason: SessionEndReason): void {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify({ reason, at: Date.now() }));
  } catch {
    // Storage inaccesible: el login se muestra sin aviso, no se rompe nada.
  }
}

/** Lee el motivo vigente sin borrarlo (seguro ante el doble render de StrictMode). */
export function peekSessionEnd(): SessionEndReason | null {
  try {
    const crudo = sessionStorage.getItem(CLAVE);
    if (!crudo) return null;
    const dato = JSON.parse(crudo) as { reason?: unknown; at?: unknown };
    if (!esMotivo(dato.reason) || typeof dato.at !== 'number') return null;
    return Date.now() - dato.at <= VIGENCIA_MS ? dato.reason : null;
  } catch {
    return null;
  }
}

export function clearSessionEnd(): void {
  try {
    sessionStorage.removeItem(CLAVE);
  } catch {
    // Nada que borrar.
  }
}
