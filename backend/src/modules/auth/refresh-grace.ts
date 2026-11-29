// ===========================================
// Ventana de gracia de la rotación del refresh token
// ===========================================
import { createHash } from 'node:crypto';

/** Cuánto sigue valiendo un refresh ya rotado para repetir la misma respuesta. */
export const REFRESH_GRACE_MS = 30_000;

/** Tope de entradas vivas: la memoria no puede crecer con el tráfico. */
const MAX_ENTRADAS = 5_000;

interface Entrada<T> {
  /** Resultado (o rotación en vuelo) del refresh que consumió ese token. */
  promesa: Promise<T>;
  userAgent: string | null;
  venceEn: number;
}

/**
 * Recuerda, por unos segundos, qué se respondió al consumir un refresh token.
 *
 * Problema que resuelve: el servidor rota el token en la primera llamada, pero
 * el navegador puede no enterarse (recarga rápida que aborta el XHR antes de
 * leer `Set-Cookie`, pestañas que refrescan a la vez, red que se cae a mitad
 * de respuesta). La llamada siguiente llega con el token viejo y, sin gracia,
 * se leía como robo: se revocaba la sesión entera.
 *
 * Con la gracia, repetir el mismo token dentro de `REFRESH_GRACE_MS` devuelve
 * el *mismo* sucesor ya emitido (idempotencia), en vez de rotar de nuevo o
 * revocar. Pasada la ventana, el token viejo vuelve a ser reuso.
 *
 * Compromiso de seguridad (documentado a propósito):
 * - Quien robe el token y lo use dentro de la ventana (y con el mismo
 *   User-Agent) obtiene el mismo sucesor que el titular. La ventana es corta
 *   y la entrada sólo se honra si la sesión sigue vigente (ver `AuthService`).
 * - Es memoria de proceso: con varias instancias sin afinidad de sesión, una
 *   repetición que caiga en otra instancia no la encuentra y se trata como
 *   reuso (comportamiento anterior, no peor).
 * - Guarda el sucesor en claro sólo en memoria y sólo `REFRESH_GRACE_MS`.
 */
export class RefreshGrace<T> {
  private readonly entradas = new Map<string, Entrada<T>>();

  constructor(
    private readonly ventanaMs: number = REFRESH_GRACE_MS,
    private readonly ahora: () => number = Date.now,
  ) {}

  /** Clave: hash del token, para no retener el JWT como clave del mapa. */
  clave(refreshToken: string): string {
    return createHash('sha256').update(refreshToken).digest('hex');
  }

  obtener(clave: string, userAgent: string | null): Promise<T> | null {
    const entrada = this.entradas.get(clave);
    if (!entrada) return null;
    if (entrada.venceEn <= this.ahora()) {
      this.entradas.delete(clave);
      return null;
    }
    // Otro cliente (User-Agent distinto) no hereda la gracia de este.
    if (entrada.userAgent !== userAgent) return null;
    return entrada.promesa;
  }

  guardar(clave: string, promesa: Promise<T>, userAgent: string | null): void {
    this.podar();
    this.entradas.set(clave, {
      promesa,
      userAgent,
      venceEn: this.ahora() + this.ventanaMs,
    });
  }

  /** Quita la entrada sólo si sigue siendo esa promesa (rotación fallida). */
  olvidar(clave: string, promesa: Promise<T>): void {
    if (this.entradas.get(clave)?.promesa === promesa) {
      this.entradas.delete(clave);
    }
  }

  get tamano(): number {
    return this.entradas.size;
  }

  private podar(): void {
    const t = this.ahora();
    for (const [clave, entrada] of this.entradas) {
      if (entrada.venceEn <= t) this.entradas.delete(clave);
    }
    while (this.entradas.size >= MAX_ENTRADAS) {
      const masVieja = this.entradas.keys().next().value;
      if (masVieja === undefined) break;
      this.entradas.delete(masVieja);
    }
  }
}
