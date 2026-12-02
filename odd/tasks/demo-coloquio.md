# Final colloquium demo: seed, venue name and login trim

Objective: a separate demo seed for the final colloquium that wipes the Docker stack and reloads everything, plus two UI fixes (official venue name, trimmed login password).
Branch: `dev-santi` (nothing pushed). Delivery: work-unit commits, no push until the user checks. Runners: backend `npx jest`, `npm run test:e2e`, `npm run lint`; frontend `npm run lint`, `npm run build`, `npm run check:all`.

## Specs

- S1 "La semilla debe incluir: Todo lo que hay ahora (usuarios cargados si es que hay, deportes, categorias, sedes, etc)" — the new script reuses the current seed as its base.
- S2 "Disciplinas (nuevas)" and "Categorias (nuevas)".
- S3 "Sedes (las mismas)" with the photos the user sent, in this order: "Sportivo San Martin, Estadio Cincuentenario, y Polideportivo Policial".
- S4 "Noticias pre-cargadas (sacalas de sitios oficiales de noticias formosenias...)" with images "obtenidas por vos en articulos oficiales". Stored as external notes (title, own-words summary, image URL, date, source link), the same model the portal sync uses.
- S5 "Mas densidad poblacional en los datos sociodemograficos del mapa de calor de participantes (al menos 1000)."
- S6 "Mas de 500 respuestas pre-cargadas de la encuesta para la correcta visualizacion de las metricas".
- S7 "Este script debe eliminar todo lo que ya hay precargado y cargarlo todo completamente nuevo." "El script debe tener un nombre descriptivo que lo diferencie del actual."
- S8 "El Club San Martin es \"Club Sportivo Gral. San Martin\""
- S10 User links for "Cómo llegar": Policial (long google.com/maps/place link), Estadio Cincuentenario https://maps.app.goo.gl/Lu6wZoyQKkw7LkGU9, Club Sportivo Gral. San Martín https://maps.app.goo.gl/QtHLtjUQmeVkfty59. Stored per venue (optional `mapsUrl`, Google Maps hosts only), editable from the panel.
- S9 "El login como super admin ... NO TIENE .trim(), y si el operario ingresa la contrasenia incorrecta con un espacio al principio, le sale error." New passwords are trimmed too, so a stored password never starts or ends with a space (assumption: otherwise the trimmed login would lock such a user out).

## Tasks

| ID | Specs | Route | Status | Commit |
|---|---|---|---|---|
| T1 | S9 | inline | done (RED 4/5 e2e, 6/11 check; GREEN 36/36, 11/11) | 6e74616 |
| T2 | S8 | inline | done | 561ff27 |
| T3 | S1-S7 | inline (one unit; no Writer trigger) | done | 7b2d6fa |
| T4 | S10 | inline | done (RED 15/25 e2e, check missing module; GREEN 25/25, 24/24) | 2dfa912 |

## Log

- L1 2026-12-02 user request (verbatim, abridged to the spec lines above; full text in the session): "Buenas, necesitamos cosas para la presentacion final, cosas que mostraremos en la plataforma al momento del coloquio final. La semilla debe ser parecida a la que tenemos actualmente ... IMPORTANTE: Este script debe eliminar todo lo que ya hay precargado y cargarlo todo completamente nuevo. ... AUN HAY CAMBIOS PENDIENTES, organiza esto de la forma mas eficiente para resolverlo todo y luego continuamos con mas cambios"
- L2 Mapping: the base seed is idempotent upserts (seed.ts, 1960 lines) compiled to dist/prisma/seed.js and run with `node` in the backend container; `prisma/` is copied into the runtime image, so assets under prisma/ travel with it. The survey campaign is born BORRADOR with no answers; seed-survey-responses.ts generates answers. News sync stores external notes with the image as an https URL (frontend CSP allows https images). Venue photos live in MinIO under `venues/<id>/<uuid>-foto.<ext>`.
- L3 News research: 12 official articles (formosa.gob.ar Deportes section and Agenfor), 2024-2026, every page and image returned HTTP 200.
- L4 Finding (not changed, out of scope): the portal sync stores `sourceUrl` as `https://www.formosa.gob.ar/noticia/<id>/0/x`, which now answers 404; `/noticia/<id>/905/x` answers 200. Synced notes link to a dead page. The colloquium seed uses the real article URLs.
- L5 Seed run on the Docker stack (`npm run db:demo:coloquio -- --yes`, exit 0): 26 tables truncated, 9 disciplines, 22 categories, 3 venues with photo, 12 external news, 1327 participants (1290 count on the map, 34 localities, only the base seed's deliberate "Colonia Aquino" off-map), 64 teams, 540 survey answers on the ACTIVA campaign. A second run (`node dist/prisma/seed-demo-coloquio.js`) gave identical counts and deleted the 3 photos of the first run (no orphans).
- L6 Browser: /sedes shows "Club Sportivo Gral. San Martín" and each photo on its venue; /noticias shows the official notes with their photos (12/12 images load); /mapa 1.290 atletas, 34 localidades; /disciplinas 9 with icons; /encuesta open to answer.
- L7 Suites: backend lint, jest 398/398, e2e 1121/1121; frontend lint, build, check:all 18/18.
- L8 Independent verifier (Risk item 2, login): PASS S1-S9, no blockers. Advisories: a password saved with edge spaces before this change no longer logs in (accepted assumption in S9); if the seed fails after the TRUNCATE the base stays empty until it runs again; 2 base-seed participants have no inscription.
- L9 2026-12-02 user request (verbatim): "Ok, ahora necesito que corrigas los links directos a las ubicaciones a Google Maps" with the three links. "Cómo llegar" built an address search; now each venue stores its link (nullable `maps_url`, migration 20261202120000). Both short links resolve (302) to the right Google Maps place. Colloquium seed rerun (exit 0, same counts); /sedes opens each venue's exact link in a new tab with noopener. Suites: backend lint, jest 398/398, e2e 1137/1137; frontend lint, build, check:all 19/19. Not seen in the browser: the new panel form field (needs the user's login); covered by check:venue-maps.
