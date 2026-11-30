// ===========================================
// useNow — reloj que se actualiza solo
// ===========================================
import { useEffect, useState } from 'react';

/**
 * Devuelve `Date.now()` y lo refresca cada `everyMs` (30 s por defecto). Sirve
 * para cosas que vencen con el tiempo (el DNI en staging vence a las 2 h): el
 * render no puede llamar a `Date.now()` directo (es impuro), y sin esto el
 * aviso de "venció" recién aparecería con la próxima interacción.
 */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(timer);
  }, [everyMs]);
  return now;
}
