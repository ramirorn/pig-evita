# UX for non-expert users: errors, drafts and session (final stage)

Objective: verify the fixes merged from dev-ramiro (4985bec), report the status of the known uncovered cases, and fix the UX issues that most affect non-expert users.
Branch: `dev-santi` (dev-ramiro merged locally in c71087c, nothing pushed). Delivery: work-unit commits, no push until the user checks. Runners: frontend `npm run lint`, `npm run build`, `npm run check:all`; backend `npx jest`, `npm run test:e2e`.

## Specs

- S1 Verify every row of the "Lo resuelto" table (rows 1, 2, 3, 4, 6, 7, 8) is really fixed, live against the Docker stack where possible.
- S2 Report whether each "Casos no cubiertos y riesgos conocidos" item is still pending or solved, skipping HTTPS ("Lo del HTTPS pasalo por encima").
- S3 "“Sin internet” y “error del servidor” muestran el mismo mensaje." Expected copy: "No hay conexión a internet. Revisala y volvé a intentar; lo que cargaste sigue acá."
- S4 "Los mensajes no dicen qué hacer." "El patrón del uploader (qué pasó y qué hacer) se puede llevar al resto."
- S5 "Los errores de envío deberían quedar fijos en la pantalla, junto al botón." (individual inscription submit)
- S6 "La inscripción individual pública no guarda borrador." (the individual wizard now lives in the delegate flow, b47a5e3)
- S7 "No hay aviso al salir de un formulario con cambios sin guardar."
- S8 "No encontré un mensaje que explique que la sesión venció." and the admin "pierde lo que estaba escribiendo".
- S9 "Pueden salir mensajes en inglés (menor)." e.g. "firstName must be a string".

## Tasks

| ID | Specs | Route | Status | Commit |
|---|---|---|---|---|
| T1 | S1, S2 (+ gaps: public GET /disciplines cache delays icons; "venueId debe ser un UUID válido" names an internal field; audit field names in English) | inline | done | 46c9374, a5bee24 (calendar msg), 1fa7b47 |
| T2 | S3, S4 (`getFriendlyError` copy + `check:errors`) | inline | done | c54e98a |
| T3 | S5, S6, S7 (individual wizard inline error, owner-scoped draft, unsaved-changes guard) | delegated: Writer trigger (a), parallel unit with disjoint surface, ~250 lines | done (independent verifier: item 2) | f6f2df7 |
| T4 | S8 (return to the same page after re-login) | inline | done | 84fdf5e |
| T5 | S9 (enum messages without raw codes, unlabeled fields) | inline | done | a5bee24 |

## Log

- L1 2026-11-30 user request (verbatim): "Bien, ahora quiero que hagas algo parecido, pero con estos aspectos que te voy a ir remarcando que mis companieros detectaron. Estos aspectos son falencias que el sistema probablemente aun este contemplando. Sigue el mismo proceso de trabajo que aplicamos ayer. Los temas a indagar, relevar, diagnosticar y resolver vienen en las capturas de pantalla que te paso ahora. Lo del HTTPS pasalo por encima, aun no hemos hablado bien con el organismo que se va a encargar del deploy. Necesito que primero que nada leas bien lo que dice en la captura que tiene la tablita de \"que pasaba\" - \"que se hizo\", y hagas un relevamiento y confirmacion de que, efectivamente, todos esos problemas se solucionaron. Posterior a eso, necesito que comiences por la captura que dice \"casos no cubiertos y riesgos conocidos\", haz lo mismo, ve punto por punto (saltandote lo de HTTPS) y observa si esos casos siguen pendientes o si ya se han solucionado. Por ultimo, ve por la captura que dice \"Lo que mas afecta a este publico, por prioridad\". El formato de entrega de esto es el mismo que el de ayer, una breve explicacion de lo que faltaba, lo que se hizo y la confirmacion del correcto funcionamiento y de la solucion de estos problemas, todo esto posterior a la exhaustiva revision de los campos, claramente."
- L2 2026-11-30 user decision: merge dev-ramiro into dev-santi ("Fusionar en dev-santi (Recomendado)"). Merged clean as c71087c; stack rebuilt, migration add_discipline_icon applied.
- L3 Mapping: the four uncovered cases are all still pending (referee scope = accepted risk VULN-07; ENTRENADOR/OPERADOR_MESA reach no endpoint; QR scan/offline deferred to V3 in spec.md:177; no backup tooling). Public self-inscription was replaced by delegate inscription in b47a5e3; the individual wizard runs in DelegateInscriptionPage.
- L4 Live checks (Docker stack, API + browser pane): rows 1-4, 6-8 confirmed. Gaps found and fixed: public /disciplines cached 10+10 min (icon change late), calendar id message named `venueId`, audit field names shown in humanized English ("Reason", "Sessions revoked"; 80 DTO fields missing).
- L5 Browser evidence: reload keeps the session; individual draft restored after F5 at step 3 with DNI tokens; leave guard fired with the expected copy and kept the user on the page; offline submit shows "No se pudo registrar la inscripción. No hay conexión a internet. Revisala y volvé a intentar; lo que cargaste sigue acá." still on screen after 7 s; login with a stored return path went to /admin/sedes.
- L6 Finding (not changed, design decision): the backend keeps one refresh token per user (`user.refreshToken`). A second login with the same account replaces the first session, and the first browser's next refresh is treated as token reuse ("Cerramos tu sesión por seguridad"). Teammates sharing the admin account will knock each other out; recommend one user per person.
- L7 Suites: backend jest 398+ and e2e green after fixing two cache tests; frontend tsc -b, lint, build, check:all 17/17.
- L8 Independent verifier (item 2): PASS for S5-S8, no blockers. Advisories: expired drafts stay in localStorage until logout (same as roster); a return path could be reused by the next user logging in within 10 min on the same browser (path only, role still checked). Lint: 4 prettier errors from 4985bec fixed in 5a00659. Backend jest 398/398, e2e 1116/1116.
