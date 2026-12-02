-- Google Maps link of a venue ("Cómo llegar"), pasted by the admin.
--
-- New nullable column: no existing row changes. Venues without a link keep
-- opening a Google Maps search for their address.
ALTER TABLE "venues" ADD COLUMN "maps_url" TEXT;
