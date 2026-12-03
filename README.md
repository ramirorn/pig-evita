<div align="center">

<img src="frontend/public/logo-sinfondo.png" alt="Juegos Evita Formoseños" width="140" />

# Plataforma de Gestión Deportiva — Juegos Evita Formosa

**Inscripciones, competencias, resultados y medición del impacto social de los Juegos Evita Formoseños, en un único sistema web.**

Desarrollada para la **Secretaría de Deportes y Recreación Comunitaria de la Provincia de Formosa**.

![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5%20%7C%206-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![Pruebas](https://img.shields.io/badge/pruebas-%2B1.500-2EA44F)

[Inicio rápido](#-inicio-rápido) ·
[Qué resuelve](#-el-problema-y-la-solución) ·
[Cómo funciona](#-cómo-funciona-una-edición) ·
[Arquitectura](#️-arquitectura) ·
[Comandos](#-comandos-del-entorno-docker) ·
[Documentación](#-documentación)

</div>

---

## ⚡ Inicio rápido

Con **Node.js 18+** y **Docker Desktop** (o Docker Engine con `docker compose`) en marcha. No hace falta `npm install`.

```bash
git clone https://github.com/ramirorn/pig-evita.git evita
cd evita/backend
npm run setup
```

| Qué | Dónde |
| --- | --- |
| Portal público | http://localhost:8080 |
| Panel de gestión | http://localhost:8080/admin/login |
| Usuario | `admin@juegosevita.gob.ar` (o el `SEED_ADMIN_EMAIL` del `.env`) |
| Contraseña | `npm run admin:credenciales` (desde `backend/`) |

> [!TIP]
> Para la presentación, `npm run db:demo:coloquio` carga el juego de datos completo: más de 1.000 deportistas en el mapa, 540 respuestas de encuesta y noticias oficiales. **Borra todo antes de cargar.** Ver [Comandos](#-comandos-del-entorno-docker).

---

## 🎯 El problema y la solución

Los **Juegos Evita Formoseños** son la principal competencia deportiva provincial para niños, niñas y jóvenes. En la edición 2025 reunieron **22.810 participantes** en todas sus etapas y **6.879 en las finales provinciales**, en más de **40 disciplinas**, a lo largo de los **9 departamentos** de la provincia.

Toda esa gestión se apoyaba en **planillas impresas y hojas de cálculo aisladas**.

| Antes (papel y planillas) | Con la plataforma |
| --- | --- |
| Validación manual y lenta de cada deportista | Edad, año de nacimiento y sexo validados contra la categoría al cargar |
| Riesgo de un mismo atleta inscripto dos veces | Padrón provincial único por DNI |
| Planillas que se pierden; trabajo que se repite | Borrador del plantel en el navegador ante cortes de conexión |
| Fixtures y tablas de posiciones hechos a mano | Fixture automático y posiciones calculadas solas |
| Sin estadísticas consolidadas | Panel de resumen, mapa de impacto territorial y métricas de la encuesta |
| Sin registro de quién cambió qué | Auditoría de cada acción relevante, con usuario, IP y fecha |
| Datos de menores dispersos | Roles, alcance territorial y anonimización (Ley N.° 25.326) |

**La propuesta de valor:** una única fuente de información del torneo, **validada al cargarse, auditable y con los datos de menores protegidos**. Es propiedad del Estado provincial y puede alojarse en infraestructura propia, sin licencias de terceros.

---

## 🧩 Qué hace la plataforma

La aplicación tiene dos caras: un **portal público** sin registro y un **panel de gestión** con acceso por roles.

| Módulo | Qué ofrece |
| --- | --- |
| 🔑 **Autenticación y roles** | Sesión con token de acceso de corta duración y renovación segura; 9 roles; alcance por departamento o zona. |
| 🧒 **Participantes e inscripciones** | Alta por DNI único, asistente de carga de planteles, validación contra la categoría, flujo de estados con motivo obligatorio de rechazo y código QR por inscripción. |
| 👕 **Equipos** | Planteles con titulares y suplentes según la disciplina. |
| 📄 **Documentación digital** | DNI, certificado médico y autorización de tutores; revisión por la Secretaría; acceso por enlaces temporales. |
| 🏆 **Competencias y fixture** | Etapas zonal, departamental y provincial; todos contra todos, eliminación directa y fase de grupos. |
| 📊 **Resultados y posiciones** | Carga por árbitros y administradores; tabla de posiciones pública automática. |
| 🌐 **Portal público** | Disciplinas, sedes (con foto y "Cómo llegar"), calendario, resultados, posiciones y noticias del portal oficial. |
| 🧠 **Encuesta socioeducativa** | Cuestionario anónimo para los deportistas, editable por el equipo de Psicología, con panel de métricas y modo presentación. |
| 🗺️ **Mapa de impacto** | Participación por localidad sobre el mapa del IGN, en el portal y en el panel. |
| 📑 **Reportes y auditoría** | Exportación a CSV y Excel; registro de auditoría consultable. |

<details>
<summary><b>Rutas principales</b></summary>

| Portal público | Panel de gestión |
| --- | --- |
| `/` inicio | `/admin/dashboard` resumen |
| `/disciplinas` y `/disciplinas/:id` | `/admin/participantes`, `/admin/inscripciones` |
| `/noticias` y `/noticias/:slug` | `/admin/nueva-inscripcion` (asistente de carga) |
| `/calendario` | `/admin/equipos`, `/admin/documentos` |
| `/sedes` | `/admin/competencias`, `/admin/resultados` |
| `/rankings` y `/competencias/:id` | `/admin/disciplinas`, `/admin/categorias`, `/admin/sedes` |
| `/mapa` | `/admin/noticias`, `/admin/calendario` |
| `/encuesta` y `/encuesta/responder` | `/admin/encuesta`, `/admin/metricas` (y `/presentar`) |
| | `/admin/mapa`, `/admin/reportes`, `/admin/usuarios`, `/admin/auditoria` |

</details>

---

## 🔄 Cómo funciona una edición

Toda la información se carga **una sola vez**, se valida según las reglas del torneo y queda disponible para cada actor según sus permisos.

```mermaid
flowchart LR
    A["1 · Preparación<br/>usuarios, disciplinas,<br/>categorías, sedes, calendario"] --> B["2 · Inscripción<br/>el delegado carga el plantel<br/>y recibe el código QR"]
    B --> C["3 · Revisión<br/>la Secretaría controla datos<br/>y documentos"]
    C --> D["4 · Aprobación<br/>o rechazo con motivo"]
    D --> E["5 · Competencia<br/>fixture automático<br/>por etapa"]
    E --> F["6 · Resultados<br/>árbitros y administradores"]
    F --> G["Posiciones públicas<br/>se actualizan solas"]
    A -.-> H["7 · Encuesta anónima<br/>publicada en el portal"]
    H -.-> I["Métricas y mapa de impacto"]
    G --> J["8 · Cierre<br/>reportes y auditoría"]
    I --> J
```

### Estados de una inscripción

```mermaid
stateDiagram-v2
    [*] --> PENDIENTE: el delegado envía el plantel
    PENDIENTE --> REVISADA: datos y documentos controlados
    REVISADA --> APROBADA: aprobación
    PENDIENTE --> RECHAZADA: con motivo obligatorio
    REVISADA --> RECHAZADA: con motivo obligatorio
    APROBADA --> [*]: entra al fixture
    note right of APROBADA
        Solo se aprueba desde REVISADA.
        Una inscripción aprobada
        ya no puede rechazarse.
    end note
```

### Reglas que el sistema hace cumplir

El servidor valida cada regla de la competencia, así que un error no depende de que alguien lo advierta. Algunos ejemplos:

| Situación | Comportamiento |
| --- | --- |
| DNI que ya existe en el padrón | Rechaza el alta duplicada: cada deportista tiene un único registro provincial. |
| Edad, año de nacimiento o sexo fuera de la categoría | Rechaza la inscripción e informa el rango admitido. |
| Plantel con DNI repetidos, titulares de menos o suplentes de más | Rechaza el envío con el detalle. |
| Delegado o administrador que carga personas de otro territorio | Deniega la operación. |
| Corte de conexión o sesión vencida durante la carga | El plantel queda como borrador en ese navegador durante 12 horas. |
| Documento de más de 5 MB o con contenido distinto a su extensión | Lo rechaza e informa la causa. |
| Cantidad impar de competidores en el fixture | Asigna un pase directo (*bye*). |
| Empate en eliminación directa | Exige un único ganador. |
| Grupo de respuestas de la encuesta con menos de 5 personas | No se publica: protege el anonimato. |
| 10 contraseñas incorrectas en 15 minutos | Bloquea temporalmente la cuenta. |

---

## 👥 Roles y permisos

Cada usuario tiene **un único rol** y, si es territorial, opera solo sobre su departamento o zona. «Propio» significa *solo dentro de su territorio*.

| Acción | Super Admin | Admin provincial | Admin depto. / zonal | Coordinador | Delegado | Árbitro |
| --- | :-: | :-: | :-: | :-: | :-: | :-: |
| Administrar usuarios | ✅ | 👁️ consulta | — | — | — | — |
| Configurar disciplinas, categorías, calendario, noticias y encuesta | ✅ | ✅ | — | — | — | — |
| Crear competencias y generar fixtures | ✅ | ✅ | — | — | — | — |
| Administrar sedes | ✅ | ✅ | Propio | — | — | — |
| Cargar participantes, equipos e inscripciones | ✅ | ✅ | Propio | — | Propio | — |
| Aprobar inscripciones | ✅ | ✅ | Propio (depto.) | — | — | — |
| Validar documentos | ✅ | ✅ | Propio | — | — | — |
| Cargar resultados | ✅ | ✅ | Sedes propias | — | — | Todas |
| Corregir un resultado ya cargado | ✅ | ✅ | — | — | — | — |
| Ver resumen y métricas | ✅ | ✅ | ✅ | ✅ | — | — |
| Exportar reportes | ✅ | ✅ | Propio | — | Propio | — |
| Consultar la auditoría | ✅ | ✅ | — | — | — | — |

> [!NOTE]
> Los roles **Entrenador** y **Operador de mesa** existen en el modelo pero todavía no tienen funciones asignadas. La matriz completa está en el [white paper](#-documentación) (Anexo B) y en [`documentacion/documentation.md`](documentacion/documentation.md).

> [!IMPORTANT]
> **Un usuario por persona.** El sistema mantiene una sola sesión por cuenta: si dos personas entran con la misma, la segunda cierra la sesión de la primera ("Cerramos tu sesión por seguridad") y queda registrado en la auditoría. El admin crea una cuenta para cada persona en **Panel → Usuarios** (`/admin/usuarios`).

---

## 🏗️ Arquitectura

Arquitectura cliente-servidor en tres capas, empaquetada en contenedores. El navegador solo habla con **nginx**, que sirve la SPA y deriva `/api` a la API; los servicios de datos quedan en la red interna.

```mermaid
flowchart LR
    subgraph Usuarios
        P["🌐 Público<br/>(sin registro)"]
        G["🧑‍💼 Panel<br/>(por roles)"]
    end

    subgraph Docker["Docker Compose · pgd-evita"]
        W["nginx + SPA React<br/>:8080"]
        API["API NestJS<br/>/api/v1"]
        DB[("PostgreSQL 16<br/>26 entidades")]
        R[("Redis 7<br/>caché y límites")]
        M[("MinIO<br/>documentos e imágenes")]
    end

    EXT["formosa.gob.ar<br/>noticias oficiales"]

    P --> W
    G --> W
    W -- "/api/*" --> API
    API --> DB
    API --> R
    API --> M
    API -. "sincronización diaria<br/>(opcional)" .-> EXT
```

### Stack

| Capa | Tecnologías | Para qué |
| --- | --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 8, TanStack Query 5, React Hook Form, Zod, Recharts | SPA adaptable a celular, tablet y escritorio; formularios validados; gráficos |
| **Backend** | Node.js, NestJS 11, TypeScript, Prisma 7, Passport-JWT, Argon2, Helmet, Pino | API REST versionada `/api/v1`, reglas de negocio, autenticación, autorización y registros |
| **Datos** | PostgreSQL 16, Redis 7, MinIO (compatible con S3) | Persistencia relacional, caché, límites de solicitudes y archivos |
| **Infraestructura** | Docker, Docker Compose, nginx, GitHub Actions | Entornos reproducibles e integración continua |
| **Calidad** | Jest, Supertest, Playwright, oxlint, ESLint | Pruebas unitarias, de integración y de extremo a extremo |

### Modelo de datos (entidades principales)

Las respuestas de la encuesta se asocian solo a datos agregados (localidad, categoría, disciplina), **nunca a la identidad del deportista**.

```mermaid
erDiagram
    DISCIPLINE ||--o{ CATEGORY : "tiene"
    CATEGORY ||--o{ INSCRIPTION : "recibe"
    PARTICIPANT ||--o{ INSCRIPTION : "se inscribe"
    PARTICIPANT ||--o{ DOCUMENT : "presenta"
    PARTICIPANT ||--o{ TEAM_MEMBER : "integra"
    TEAM ||--o{ TEAM_MEMBER : "plantel"
    TEAM ||--o{ INSCRIPTION : "agrupa"
    CATEGORY ||--o{ COMPETITION : "organiza"
    COMPETITION ||--o{ MATCH : "genera"
    VENUE ||--o{ MATCH : "aloja"
    MATCH ||--o{ RESULT : "registra"
    SURVEY_CAMPAIGN ||--o{ SURVEY_QUESTION : "contiene"
    SURVEY_CAMPAIGN ||--o{ SURVEY_RESPONSE : "recibe"
    SURVEY_RESPONSE ||--o{ SURVEY_ANSWER : "elige"
    LOCALITY ||--o{ SURVEY_RESPONSE : "ubica (sin identidad)"
    USER ||--o{ AUDIT_LOG : "deja rastro"
```

### Sesión y autenticación

```mermaid
sequenceDiagram
    autonumber
    participant B as Navegador
    participant N as nginx
    participant A as API NestJS
    participant D as PostgreSQL

    B->>N: POST /api/v1/auth/login (email y contraseña)
    N->>A: reenvía
    A->>D: busca el usuario y verifica Argon2
    A-->>B: token de acceso (15 min, en memoria)<br/>+ cookie de renovación httpOnly (7 días)
    B->>A: solicitudes con Authorization: Bearer
    Note over B,A: Cuando el token de acceso vence...
    B->>A: POST /api/v1/auth/refresh (cookie)
    A->>D: rota el token de renovación
    A-->>B: token nuevo (si la cookie ya se había usado: cierra la sesión)
```

---

## 🔐 Seguridad y datos personales

Los datos involucran a **menores de edad**, alcanzados por la **Ley N.° 25.326** de Protección de los Datos Personales.

- **Contraseñas:** cifradas con Argon2; las nuevas exigen 12 caracteres o más y no pueden ser comunes. Los espacios al principio y al final se ignoran.
- **Acceso:** control por rol que niega por defecto, más alcance territorial para los administradores departamentales y zonales y los delegados.
- **Fuerza bruta:** 5 intentos de inicio de sesión cada 15 minutos por IP y bloqueo de cuenta tras 10 fallos.
- **Sesiones:** cambiar contraseña, rol o territorio cierra todas las sesiones del usuario.
- **Archivos:** tipo verificado por el contenido (no por la extensión), bucket privado y acceso por enlaces temporales.
- **Auditoría:** cada acción relevante, las exportaciones y las lecturas de documentos de identidad quedan registradas.
- **Privacidad en registros y métricas:** los registros no contienen DNI ni correos; la encuesta es anónima y las métricas suprimen grupos de menos de 5 respuestas.
- **Relevamiento OWASP Top 10:2025** (noviembre de 2026): 47 hallazgos; 25 mitigados, 16 mitigados parcialmente, 5 riesgos aceptados y 1 pendiente. Detalle en [`documentacion/seguridad/relevamiento-owasp-2025.md`](documentacion/seguridad/relevamiento-owasp-2025.md).

---

## 🐳 Comandos del entorno Docker

Todos se corren desde `backend/`.

### `npm run setup`, paso a paso

```mermaid
flowchart TD
    S["npm run setup"] --> E{"¿Existe .env<br/>en la raíz?"}
    E -- "Sí" --> K["Se usa tal cual"]
    E -- "No" --> V{"¿Quedó la base de<br/>un arranque anterior?"}
    V -- "No" --> N["Crea .env con<br/>secretos al azar"]
    V -- "Sí" --> X["Se detiene: un .env nuevo<br/>no abriría esa base"]
    K --> B["Construye y levanta el stack<br/>y espera a que esté sano"]
    N --> B
    B --> D["Carga los datos de prueba<br/>si la base está vacía"]
    D --> L["Muestra cómo entrar"]
```

Si `setup` se detiene porque no hay `.env` pero sí una base anterior: recuperá el `.env` anterior (por ejemplo, de un compañero) o empezá de cero con `npm run setup -- --fresh`.

### ¿Qué comando uso?

| Situación | Comando |
| --- | --- |
| PC nueva o primera vez | `npm run setup` |
| No recuerdo la contraseña del admin | `npm run admin:credenciales` |
| El panel dice "demasiados intentos" o cambié `SEED_ADMIN_PASSWORD` | `npm run admin:sync` |
| Quiero recargar los datos de prueba sin borrar lo demás | `npm run db:demo` |
| Quiero la base solo con los datos de prueba | `npm run db:demo:reset` |
| **Preparar la demo o el coloquio** | `npm run db:demo:coloquio` |
| Quiero empezar de cero (base, archivos y secretos) | `npm run setup -- --fresh` |
| Quiero mirar la base | `npm run db:studio:docker` |
| Apagar todo (los datos quedan) | `docker compose down` (en la raíz) |

### Detalle de cada comando

| Comando | Qué hace |
| --- | --- |
| `npm run setup` | Crea el `.env` de la raíz si no existe, construye y levanta el stack `pgd-evita` (web, API, PostgreSQL, Redis y MinIO) y carga los datos de prueba. La primera vez muestra la contraseña del admin, que queda en `SEED_ADMIN_PASSWORD`. |
| `npm run admin:credenciales` | Muestra el panel, el usuario y la contraseña, y comprueba que la base la acepte. |
| `npm run admin:sync` | Pone en la base la contraseña del `.env` y suelta los bloqueos por intentos fallidos. |
| `npm run db:demo` | Aplica migraciones, corre la seed completa y limpia la caché de estadísticas. Se puede repetir: respeta lo editado desde el panel. |
| `npm run db:demo:reset` | Igual que `db:demo`, pero antes **borra toda la base** (pide confirmación; `-- --yes` no pregunta). |
| `npm run db:demo:coloquio` | **Semilla del coloquio final.** Reconstruye la imagen, **borra todo** (base completa, usuarios incluidos, y los archivos de MinIO) y carga la seed de siempre más 6 disciplinas y 18 categorías nuevas, las fotos de las sedes, 12 noticias oficiales (formosa.gob.ar y Agenfor, con enlace al original), más de 1.000 deportistas en 34 localidades y 540 respuestas en la encuesta publicada. Pide escribir `borrar` (`-- --yes` no pregunta). Siempre carga los mismos datos. |
| `npm run setup -- --fresh` | Empieza de cero: **borra** base, Redis y archivos (`docker compose down -v`), guarda el `.env` viejo como `.env.anterior-<fecha>` y crea uno nuevo. Pide escribir `borrar`. |
| `npm run db:studio:docker` | Abre Prisma Studio contra la base de Docker (requiere `npm install` en `backend/`). |

### Credenciales del admin

Cada arranque del backend alinea la contraseña del admin con `SEED_ADMIN_PASSWORD`, así que reconstruir nunca deja afuera al admin. Para usar una contraseña de equipo, editá `SEED_ADMIN_PASSWORD` en el `.env` de la raíz y corré `docker compose up -d` en la raíz. La contraseña necesita 12 caracteres o más y no puede contener palabras de plantilla como `password`, `secret`, `admin123`, `123456`, `example` o `change-me` (lista completa en [`forbidden-secrets.ts`](backend/src/common/security/forbidden-secrets.ts)); si no cumple, el backend no arranca.

El `.env` no viaja dentro del contenedor (`.dockerignore` lo excluye): Docker Compose lo lee en la raíz y pasa cada valor como variable de entorno. **Nunca se sube al repositorio.**

### Puertos

| Servicio | Dirección | Notas |
| --- | --- | --- |
| Web (portal y panel) | http://localhost:8080 | nginx; deriva `/api` a la API |
| API | http://localhost:8080/api/v1 | No se publica aparte; estado en `/api/v1/health` |
| PostgreSQL | `127.0.0.1:5435` | Usuario `evita_user`, base `juegos_evita` |
| MinIO (API S3) | http://localhost:9100 | |
| MinIO (consola) | http://localhost:9101 | Credenciales `MINIO_*` del `.env` |

Los puertos se publican solo en `127.0.0.1` (variable `BIND_HOST`).

---

## 🛠️ Desarrollo sin Docker

Para trabajar en el código con recarga en caliente. Los servicios de datos se levantan con su propio compose y la API y la web corren en tu máquina.

```bash
# 1. Servicios de datos (PostgreSQL, Redis, MinIO)
cd backend
docker compose -f docker-compose.dev.yml up -d

# 2. API en http://localhost:3000
npm install
cp .env.example .env        # en Windows: copy .env.example .env
npm run db:migrate
npm run db:seed             # opcional: datos de prueba
npm run start:dev

# 3. Web en http://localhost:5173 (en otra terminal)
cd ../frontend
npm install
cp .env.example .env
npm run dev
```

> [!NOTE]
> `db:migrate`, `db:seed`, `db:studio` y `db:reset` apuntan a `backend/.env` (este entorno), no al stack Docker.

| Comando | Backend | Frontend |
| --- | --- | --- |
| Lint | `npm run lint` (ESLint + Prettier) | `npm run lint` (oxlint) |
| Compilar | `npm run build` | `npm run build` |
| Pruebas | `npx jest` (unitarias) y `npm run test:e2e` (integración) | `npm run check:all` |
| Formato | `npm run format` | — |

---

## 🧪 Calidad y pruebas

Más de **1.500 pruebas automatizadas**, que corren en cada cambio en GitHub Actions.

| Capa | Herramienta | Qué cubre |
| --- | --- | --- |
| Unitarias del backend | Jest | Fixtures, posiciones, categorías, permisos, protección de métricas y reglas de dominio (≈ 400) |
| Integración del backend | Jest + Supertest | Contratos de la API, validaciones, seguridad y sesiones (≈ 1.100) |
| Chequeos del frontend | Scripts con esbuild | Reglas de interfaz: errores, borradores, sesión, mapa, métricas, sedes y credenciales (19) |
| Extremo a extremo | Playwright | API, escritorio y celular sobre un stack aislado ([`e2e/`](e2e/)) |

```mermaid
flowchart LR
    PR["Push o pull request"] --> AU["Auditoría de dependencias<br/>(críticos bloquean)"]
    PR --> BE["Backend<br/>lint · build · unitarias · integración"]
    PR --> FE["Frontend<br/>lint · build · checks"]
    PR --> E2E["Playwright<br/>stack aislado · API · escritorio · celular"]
```

---

## 📁 Estructura del repositorio

```text
.
├── backend/                 API NestJS
│   ├── src/modules/         auth, users, participants, inscriptions, teams, documents,
│   │                        disciplines, categories, competitions, results, venues,
│   │                        calendar, news, survey, metrics, stats, reports, audit…
│   ├── prisma/              schema, migraciones y semillas (seed.ts, seed-demo-coloquio.ts)
│   ├── scripts/             docker-dev.mjs: setup, credenciales, demo y coloquio
│   └── test/                pruebas de integración (*.e2e-spec.ts)
├── frontend/                SPA React
│   ├── src/pages/           portal público y panel de gestión
│   └── scripts/             chequeos del frontend (check:*)
├── e2e/                     suite Playwright con su propio stack aislado
├── documentacion/           especificación, plan, auditorías, seguridad y marco legal
├── odd/tasks/               bitácoras de las últimas funcionalidades
└── docker-compose.yml       stack local completo (pgd-evita)
```

---

## 📚 Documentación

| Documento | Contenido |
| --- | --- |
| **White paper** (`White_Paper_PGD_Evita.docx`, entregado a la cátedra) | Problema, mercado, producto, arquitectura, casos límite, hoja de ruta, Lean Canvas, guía por rol (Anexo B) y despliegue (Anexo C) |
| [`documentacion/documentation.md`](documentacion/documentation.md) | Arquitectura, endpoints de la API, modelo de datos, roles y seguridad |
| [`documentacion/spec.md`](documentacion/spec.md), [`plan.md`](documentacion/plan.md), [`tasks.md`](documentacion/tasks.md) | Especificación funcional, plan técnico y tareas (desarrollo guiado por especificaciones) |
| [`documentacion/auditoria-funcional.md`](documentacion/auditoria-funcional.md) | Auditoría funcional y sus correcciones |
| [`documentacion/seguridad/relevamiento-owasp-2025.md`](documentacion/seguridad/relevamiento-owasp-2025.md) | Hallazgos de seguridad, mitigaciones y riesgos aceptados |
| [`documentacion/legal/marco-legal.md`](documentacion/legal/marco-legal.md) | Marco legal aplicable y matriz de cumplimiento |
| [`documentacion/README.md`](documentacion/README.md) | Índice completo de la documentación |

---

## 🗺️ Estado y hoja de ruta

El proyecto es un **producto mínimo viable funcional en entorno local**. Todos los módulos están implementados y probados; falta el despliegue en el servidor provincial.

```mermaid
timeline
    title Hoja de ruta
    Feb a ago 2026 : Relevamiento y análisis : Entrevistas con la Secretaría y con Psicología
    Jul a ago 2026 : Núcleo del sistema : Autenticación, participantes, inscripciones con QR, fixture y resultados
    Ago a oct 2026 : Portal y módulos institucionales : Noticias, encuesta, documentos, mapa de impacto, contenedores
    Nov 2026 : Calidad y seguridad : Auditoría funcional y relevamiento OWASP
    Nov a dic 2026 : Cierre académico : Entrega del trabajo final y unificación de ramas
    Próxima etapa : Puesta en producción : HTTPS, respaldos automáticos, catálogo real, prueba piloto
    Mediano plazo : Operación en sedes : App móvil sin conexión con lector QR y doble factor
    Largo plazo : Evolución : Histórico multianual y otras competencias de la Secretaría
```

### Límites conocidos de esta versión

- Los árbitros no tienen alcance territorial (riesgo aceptado, compensado con la auditoría).
- No hay lectura de códigos QR ni carga sin conexión en las sedes; el borrador local protege solo la carga del plantel.
- Los respaldos no están automatizados: el Anexo C del white paper propone el procedimiento (`pg_dump` diario y copia de MinIO).
- La conexión cifrada (HTTPS) está preparada pero no configurada, porque depende del servidor definitivo.
- Fuera de alcance: la etapa nacional, la logística (transporte, alojamiento, alimentación) y la importación masiva de padrones.

---

## 👥 Equipo

Trabajo Final Integrador de **Práctica Profesional III** — Tecnicatura Superior en Desarrollo de Software Multiplataforma, **Instituto Politécnico Formosa** (2026).

| Integrante | Rol |
| --- | --- |
| **Ayala, Santiago Tomás** | Desarrollo backend; análisis de seguridad y de negocio |
| **Colman, Máximo Javier Alexis** | Scrum Master y enlace con los interesados |
| **Pereyra Román, Ramiro** | DevOps y análisis de datos |
| **Zigarán, Lucas Natanael** | Desarrollo frontend y base de datos |

**Docentes:** Prof. Badaracco, Miguel Mateo · Prof. Centurión, Joel Luis.

Con la colaboración de referentes de la Secretaría de Deportes y Recreación Comunitaria y de su equipo de Psicología, que diseñó el cuestionario socioeducativo.

<div align="center">

<sub>Hecho en Formosa, para los deportistas de Formosa. 🏅</sub>

</div>
