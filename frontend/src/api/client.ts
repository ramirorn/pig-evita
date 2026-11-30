// ===========================================
// Axios Client — Centralized HTTP Client
// ===========================================
import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { API_BASE_URL } from '@/lib/apiBase';
import { huboSesionPrevia } from '@/lib/sessionHint';
import { recordSessionEnd, type SessionEndReason } from '@/store/sessionEndReason';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
  // Necesario para que el navegador mande la cookie httpOnly del refresh token.
  withCredentials: true,
});

// ============ ACCESS TOKEN (SÓLO EN MEMORIA) ============

/**
 * El access token vive en una variable de módulo, nunca en `localStorage`
 * (hallazgo C-03).
 *
 * Con el token en `localStorage`, cualquier XSS podía leerlo y quedarse con la
 * sesión. En memoria muere con la pestaña; el precio es que al recargar la
 * página hay que pedir uno nuevo, y para eso está la cookie httpOnly del
 * refresh token, que JavaScript no puede leer (ver `auth.store.tsx`).
 */
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string): void {
  accessToken = token;
}

export function clearAccessToken(): void {
  accessToken = null;
}

/**
 * Borra los restos del esquema anterior.
 *
 * Las sesiones abiertas antes de este cambio dejaron el access token, el refresh
 * token y el objeto `user` en `localStorage`. Ya no se leen, pero seguirían ahí
 * hasta que el usuario limpie el navegador — y un refresh token olvidado sigue
 * siendo un secreto expuesto a cualquier XSS. Se puede eliminar esta función
 * después de un ciclo de release.
 */
function purgeLegacyAuthStorage(): void {
  try {
    for (const key of ['evita_access_token', 'evita_refresh_token', 'evita_user']) {
      localStorage.removeItem(key);
    }
  } catch {
    // localStorage inaccesible (modo privado, SSR): nada que limpiar.
  }
}

purgeLegacyAuthStorage();

// ============ REQUEST INTERCEPTOR ============

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (accessToken && config.headers) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// ============ REFRESH SINGLETON ============

/**
 * Promesa única de refresh en vuelo.
 *
 * Reemplaza al par `isRefreshing` + `failedQueue` (hallazgo A-03): con aquel
 * esquema, N requests que fallaban con 401 a la vez podían disparar más de una
 * llamada a `/auth/refresh`, y como el backend **rota** el refresh token, la
 * segunda llegaba con un token ya consumido y cerraba la sesión por seguridad.
 *
 * Ahora todas las requests concurrentes esperan a la misma promesa: una sola
 * llamada a `/auth/refresh` por ráfaga de 401.
 */
let refreshPromise: Promise<string> | null = null;

/** Un 200 sin access token: respuesta inservible, termina en logout limpio (R24). */
class RespuestaDeRefreshInvalida extends Error {}

/**
 * Por qué falló un refresh:
 * - `expired` / `revoked`: el servidor dijo que la sesión ya no existe (401/403).
 *   `revoked` cuando el motivo es de seguridad (token reusado desde otro lado).
 * - `transient`: no sabemos si la sesión sigue viva (sin red, timeout, 5xx,
 *   429 del rate limit). **No** es un logout: el token de refresh puede estar
 *   perfectamente vigente y cerrar la sesión acá era el bug de "me desloguea
 *   solo al recargar".
 */
export type RefreshFailure = SessionEndReason | 'transient';

export function classifyRefreshError(error: unknown): RefreshFailure {
  if (error instanceof RespuestaDeRefreshInvalida) return 'expired';
  if (!axios.isAxiosError(error)) return 'transient';

  const status = error.response?.status;
  if (status !== 401 && status !== 403) return 'transient';

  const mensaje = (error.response?.data as { message?: unknown } | undefined)?.message;
  return typeof mensaje === 'string' && /seguridad/i.test(mensaje) ? 'revoked' : 'expired';
}

/** Pausa antes del único reintento por fallo transitorio. */
const REINTENTO_REFRESH_MS = 600;

const esperar = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Serializa el refresh entre pestañas con Web Locks (cuando el navegador los
 * tiene). La cookie es compartida: dos pestañas que refrescan a la vez rotaban
 * el mismo token. Dentro del lock, la segunda ya manda la cookie nueva que dejó
 * la primera. Sin la API, se sigue sin lock (el backend tolera la repetición).
 */
function conLockEntrePestanas<T>(tarea: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!locks?.request) return tarea();
  return locks.request('evita-auth-refresh', tarea) as Promise<T>;
}

async function pedirRefresh(): Promise<string> {
  const response = await axios.post<{ accessToken: string }>(
    `${API_BASE_URL}/auth/refresh`,
    null,
    { withCredentials: true }, // manda la cookie httpOnly
  );

  // La respuesta viene envuelta por el interceptor del backend
  // (`{ success, data }`) sólo si pasa por `apiClient`; acá usamos `axios`
  // pelado a propósito, para no reentrar en este mismo interceptor.
  const data = response.data as Partial<{ accessToken: string }> & {
    data?: Partial<{ accessToken: string }>;
  };
  const token = data.data?.accessToken ?? data.accessToken;

  // Un 200 sin el campo dejaba la promesa resuelta "con éxito" y el reintento
  // salía con `Bearer undefined`: sesión zombie sin logout (hallazgo R24).
  if (typeof token !== 'string' || token === '') {
    throw new RespuestaDeRefreshInvalida(
      'La respuesta de /auth/refresh no trajo un access token válido',
    );
  }

  setAccessToken(token);
  return token;
}

async function refrescarConReintento(): Promise<string> {
  try {
    return await pedirRefresh();
  } catch (error) {
    // Sin red / timeout / 5xx: un reintento corto. Es seguro porque el backend
    // devuelve el mismo sucesor si el primer intento sí rotó el token pero la
    // respuesta se perdió. El 429 no se reintenta: insistir empeora el límite.
    const sinRespuestaUtil =
      axios.isAxiosError(error) &&
      (error.response === undefined || error.response.status >= 500);
    if (!sinRespuestaUtil) throw error;
    await esperar(REINTENTO_REFRESH_MS);
    return pedirRefresh();
  }
}

/**
 * Único camino del frontend hacia `POST /auth/refresh` (hallazgo R19).
 *
 * Se exporta para que `auth.api.ts` la use en lugar de disparar su propia
 * request: el backend **rota** el refresh token, así que dos caminos
 * independientes al endpoint son exactamente la condición que este
 * single-flight vino a cerrar.
 */
export function refreshAccessToken(): Promise<string> {
  refreshPromise ??= conLockEntrePestanas(refrescarConReintento).finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

// ============ AVISO DE SESIÓN EXPIRADA ============

type SessionExpiredListener = () => void;

const sessionExpiredListeners = new Set<SessionExpiredListener>();

/**
 * Suscribe un callback al evento "la sesión ya no se puede recuperar".
 *
 * `handleSessionExpired` vive fuera del árbol de React y por eso no podía tocar
 * el estado del `AuthProvider` (hallazgo R25). Dentro de `/admin` no se notaba
 * —el `window.location.href` recarga la página y con eso se va todo— pero
 * **fuera** de `/admin` sólo se borraba el token: el store seguía con `user`
 * poblado e `isAuthenticated` en `true`, así que volver al admin con el router
 * (sin recarga) pasaba `ProtectedRoute` con un usuario fantasma y cada query
 * rebotaba en 401. Con esta suscripción el store se entera y suelta el usuario.
 *
 * Devuelve la función para desuscribirse (pensada para el cleanup de un
 * `useEffect`).
 */
export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

/** Sesión no recuperable: se limpia el token y se saca al usuario del admin. */
function handleSessionExpired(reason: SessionEndReason): void {
  clearAccessToken();
  // Antes de avisar y redirigir: el login lee el motivo al montar.
  // Sólo si este navegador tuvo sesión: a un anónimo no se le avisa que "venció".
  if (huboSesionPrevia()) recordSessionEnd(reason);

  // Avisar siempre, también antes del redirect: si la navegación se demora o
  // no ocurre, el estado de React igual queda consistente con el token vacío.
  for (const listener of sessionExpiredListeners) {
    listener();
  }

  if (window.location.pathname.startsWith('/admin')) {
    window.location.href = '/admin/login';
  }
}

// ============ RESPONSE INTERCEPTOR ============

apiClient.interceptors.response.use(
  (response) => {
    // Unwrap the NestJS `{ success: true, data: ..., meta?: ... }` response structure
    if (response.data && typeof response.data === 'object' && 'success' in response.data && 'data' in response.data) {
      if ('meta' in response.data) {
        response.data = { data: response.data.data, meta: response.data.meta };
      } else {
        response.data = response.data.data;
      }
    }
    return response;
  },
  async (error: AxiosError) => {
    // `error.config` es opcional en Axios (un error de red disparado antes de
    // armar la request no lo trae), y el tipo lo decía a medias: `:196` usaba
    // `originalRequest?.url` pero `:200` accedía a `._retry` sin guard. La
    // inconsistencia sugería que uno de los dos estaba mal; el que estaba mal
    // era el segundo. Con el `| undefined` explícito, TypeScript obliga a
    // decidir, y la decisión correcta es no reintentar lo que no se puede
    // reintentar: sin `config` no hay request que reenviar (R31).
    const originalRequest = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    const isAuthEndpoint =
      originalRequest?.url?.includes('/auth/login') ||
      originalRequest?.url?.includes('/auth/refresh');

    // 401 en una request normal: intentar renovar el access token una vez.
    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;

      try {
        const token = await refreshAccessToken();

        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${token}`;
        }
        return apiClient(originalRequest);
      } catch (refreshError) {
        const falla = classifyRefreshError(refreshError);
        // Sin red / 429 / 5xx no sabemos si la sesión sigue viva: no se la
        // cierra. La request original falla con su 401 y la próxima intenta
        // renovar de nuevo.
        if (falla === 'transient') return Promise.reject(error);
        handleSessionExpired(falla);
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  },
);

export default apiClient;
