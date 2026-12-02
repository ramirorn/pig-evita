// ===========================================
// Venue "Cómo llegar" link
// ===========================================
//
// The admin can paste the Google Maps link of a venue (`mapsUrl`). It is
// opened as is, so only Google Maps links count: the same allowlist as the
// backend (backend/src/modules/venues/maps-url.ts; check:venue-maps keeps them
// equal). Without a valid link, "Cómo llegar" searches the address, as before.
import { safeExternalUrl } from '@/lib/utils';

/** Hosts that are Google Maps on any path. */
export const GOOGLE_MAPS_HOSTS: ReadonlySet<string> = new Set([
  'maps.app.goo.gl',
  'maps.google.com',
  'maps.google.com.ar',
]);

/** Hosts that are Google Maps only under `/maps`. */
export const GOOGLE_MAPS_HOSTS_UNDER_MAPS_PATH: ReadonlySet<string> = new Set([
  'google.com',
  'www.google.com',
  'google.com.ar',
  'www.google.com.ar',
  'goo.gl',
]);

export const GOOGLE_MAPS_LINK_MESSAGE =
  'El link de Google Maps no es válido: copialo desde Google Maps con "Compartir" (por ejemplo https://maps.app.goo.gl/...)';

/** Fixed search base: never built from backend data. */
const MAPS_SEARCH_BASE = 'https://maps.google.com/';

/** Is `value` an https Google Maps link, with no credentials or port? */
export function isGoogleMapsLink(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  if (GOOGLE_MAPS_HOSTS.has(host)) return true;
  return (
    GOOGLE_MAPS_HOSTS_UNDER_MAPS_PATH.has(host) &&
    (url.pathname === '/maps' || url.pathname.startsWith('/maps/'))
  );
}

/**
 * Where "Cómo llegar" goes: the saved Google Maps link, or a search for the
 * address. `null` when there is nothing safe to link (the caller shows no link).
 */
export function venueDirectionsUrl(venue: {
  address?: string | null;
  locality?: string | null;
  mapsUrl?: string | null;
}): string | null {
  if (isGoogleMapsLink(venue.mapsUrl)) return venue.mapsUrl;
  // `address` and `locality` are free text from the backend: if the helper
  // cannot build a clean https URL, there is no link.
  return safeExternalUrl(MAPS_SEARCH_BASE, {
    q: `${venue.address ?? ''} ${venue.locality ?? ''} Formosa`,
  });
}
