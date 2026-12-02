// Entry point for scripts/check-venue-maps.mjs. Re-exports the real source only.
export {
  GOOGLE_MAPS_HOSTS,
  GOOGLE_MAPS_HOSTS_UNDER_MAPS_PATH,
  isGoogleMapsLink,
  venueDirectionsUrl,
} from '@/lib/venues/venueMapsLink';
export { venueSchema } from '@/schemas/venues';
