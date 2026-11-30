// ===========================================
// Auth Store — React Context
// ===========================================
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import { authApi, type LoginPayload } from '@/api/auth.api';
import { classifyRefreshError, clearAccessToken, onSessionExpired } from '@/api/client';
import { resetQueryCache } from '@/lib/queryClient';
import {
  convieneRestaurarSesion,
  huboSesionPrevia,
  marcarSesion,
  olvidarSesion,
} from '@/lib/sessionHint';
import { clearSessionEnd, recordSessionEnd } from '@/store/sessionEndReason';
import {
  cerrarSesionBorradorPlantel,
  fijarDuenioBorradorPlantel,
} from '@/pages/admin/inscription/rosterDraft';
import {
  cerrarSesionBorradorIndividual,
  fijarDuenioBorradorIndividual,
} from '@/pages/public/inscription/individualDraft';
import { type AuthUserProfile, type UserRole } from '@/types';

// ============ TYPES ============

type AuthUser = AuthUserProfile;

interface AuthState {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  /** Devuelve el usuario logueado para que el llamador decida a dónde llevarlo. */
  login: (payload: LoginPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  hasRole: (...roles: UserRole[]) => boolean;
}

// ============ CONTEXT ============

const AuthContext = createContext<AuthState | undefined>(undefined);

// ============ PROVIDER ============

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const isAuthenticated = !!user;

  /**
   * Rehidratación de la sesión al arrancar.
   *
   * Nada de esto sale de `localStorage` (hallazgos C-03 y F17): el access token
   * vive en memoria y se pierde al recargar, así que se pide uno nuevo con la
   * cookie httpOnly del refresh token, y recién entonces se traen los datos del
   * usuario desde `/auth/me`. El servidor es la única fuente de verdad sobre
   * quién está logueado y con qué rol.
   *
   * Un visitante anónimo del portal no dispara el refresh (F-26): sólo se
   * intenta si este navegador tuvo sesión (`sessionHint`) o si se abre una
   * pantalla del panel, que la exige igual.
   */
  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      if (!convieneRestaurarSesion(window.location.pathname)) {
        setIsLoading(false);
        return;
      }
      try {
        await authApi.refresh();
        const profile = await authApi.me();
        marcarSesion();
        // Antes de `setUser`: el wizard de planteles lee su borrador al montar.
        fijarDuenioBorradorPlantel(profile.id);
        fijarDuenioBorradorIndividual(profile.id);
        if (!cancelled) setUser(profile);
      } catch (error) {
        const tuvoSesion = huboSesionPrevia();
        const falla = classifyRefreshError(error);
        clearAccessToken();
        if (falla === 'transient') {
          // Sin red / 429 / 5xx: no sabemos si la sesión sigue viva. NO se
          // olvida la marca (la cookie puede estar perfectamente vigente y el
          // próximo intento la recupera), sólo se avisa si había sesión.
          if (tuvoSesion) recordSessionEnd('network');
        } else {
          // El servidor dijo que no hay sesión: eso sí es definitivo.
          olvidarSesion();
          if (tuvoSesion) recordSessionEnd(falla);
        }
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    restoreSession();

    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Sesión expirada fuera del árbol de React (hallazgo R25).
   *
   * `handleSessionExpired` (en `client.ts`) borra el access token cuando el
   * refresh ya no se puede recuperar, pero no puede tocar este estado. Dentro
   * de `/admin` daba igual porque recarga la página; fuera de `/admin` quedaba
   * un usuario fantasma acá adentro: `isAuthenticated` en `true` y
   * `useQueryScope` devolviendo el `userId` de una sesión que ya no existe, así
   * que volver al admin con el router pasaba `ProtectedRoute` y cada query
   * rebotaba en 401. Soltando el usuario, el router manda al login como
   * corresponde.
   *
   * No se vacía la cache acá a propósito: los observers montados la repueblan
   * al instante con la clave del usuario viejo y eso genera una ráfaga de
   * requests condenadas (401, porque el token ya está limpio) compitiendo con
   * el redirect. Contra el cruce de sesiones ya protege el `resetQueryCache()`
   * del login, que corre antes de que el usuario nuevo quede seteado.
   */
  useEffect(
    () =>
      onSessionExpired(() => {
        olvidarSesion();
        setUser(null);
      }),
    [],
  );

  const login = useCallback(async (payload: LoginPayload) => {
    const response = await authApi.login(payload);

    // Cubre el caso en que la sesión anterior terminó sin pasar por logout
    // (token vencido, refresh fallido): la cache podría tener datos del usuario
    // anterior y este login los heredaría.
    await resetQueryCache();

    // VULN-18: el borrador de plantel es de quien lo cargó. Si entra otro
    // usuario en este navegador, el del anterior se borra acá, antes de que
    // el wizard pueda leerlo.
    fijarDuenioBorradorPlantel(response.user.id);
    fijarDuenioBorradorIndividual(response.user.id);
    clearSessionEnd();
    marcarSesion();
    setUser(response.user);

    return response.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      // Vaciar la cache ANTES de soltar el usuario: si el usuario B loguea en el
      // mismo navegador, no debe ver nada de A (hallazgo F3). Va en el `finally`
      // para que también se limpie si la request de logout falla.
      await resetQueryCache();
      clearAccessToken();
      olvidarSesion();
      // VULN-18: cerrar sesión borra el plantel a medio cargar (DNI, fecha de
      // nacimiento y domicilio de menores) en una PC que puede ser compartida.
      cerrarSesionBorradorPlantel();
      cerrarSesionBorradorIndividual();
      setUser(null);
    }
  }, []);

  const hasRole = useCallback(
    (...roles: UserRole[]) => {
      if (!user) return false;
      return roles.includes(user.role);
    },
    [user],
  );

  return (
    <AuthContext.Provider
      value={{ user, isAuthenticated, isLoading, login, logout, hasRole }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// ============ HOOK ============

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
