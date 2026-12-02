// ===========================================
// Google Maps link of a venue ("Cómo llegar")
// ===========================================
//
// The admin pastes the link Google Maps gives them (short `maps.app.goo.gl`
// links or the long `google.com/maps/place/...` ones). The public venue card
// opens it as is, so only Google Maps links are accepted: an arbitrary URL
// there would be a phishing link with the province's name on it.
import { Transform } from 'class-transformer';
import { ValidateBy, type ValidationOptions } from 'class-validator';

export const MAX_LARGO_LINK_MAPS = 2048;

export const MENSAJE_LINK_MAPS =
  'El link de Google Maps no es válido: copialo desde Google Maps con "Compartir" (por ejemplo https://maps.app.goo.gl/...)';

/** Hosts that are Google Maps on any path. */
const HOSTS_DE_MAPS = new Set([
  'maps.app.goo.gl',
  'maps.google.com',
  'maps.google.com.ar',
]);

/** Hosts that are Google Maps only under `/maps`. */
const HOSTS_CON_RUTA_MAPS = new Set([
  'google.com',
  'www.google.com',
  'google.com.ar',
  'www.google.com.ar',
  'goo.gl',
]);

/** Is `valor` an https Google Maps link, with no credentials or port? */
export function esLinkDeGoogleMaps(valor: unknown): boolean {
  if (typeof valor !== 'string') return false;
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) {
    return false;
  }
  const host = url.hostname.toLowerCase();
  if (HOSTS_DE_MAPS.has(host)) return true;
  return (
    HOSTS_CON_RUTA_MAPS.has(host) &&
    (url.pathname === '/maps' || url.pathname.startsWith('/maps/'))
  );
}

/** Validates the value with `esLinkDeGoogleMaps`. */
export function LinkDeGoogleMaps(opciones?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'linkDeGoogleMaps',
      validator: {
        validate: (valor: unknown) => esLinkDeGoogleMaps(valor),
        defaultMessage: () => MENSAJE_LINK_MAPS,
      },
    },
    opciones,
  );
}

/**
 * Trims the link; empty or blank becomes `null`, which removes it on edit
 * (`@IsOptional` lets `null` through without validating it).
 */
export function LinkVacioANull(): PropertyDecorator {
  return Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const recortado = value.trim();
    return recortado === '' ? null : recortado;
  });
}
