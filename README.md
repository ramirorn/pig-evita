# Plataforma Integral de Gestión Juegos Evita Formosa

Este repositorio contiene el código fuente de la plataforma de los Juegos Evita Formosa. El proyecto está dividido en dos partes principales:
- **Backend:** Desarrollado con NestJS, Prisma, PostgreSQL y Redis.
- **Frontend:** Desarrollado con React, Vite y TailwindCSS.

A continuación, encontrarás una guía paso a paso para levantar el proyecto en tu entorno local.

## ⚡ Todo en Docker con un comando (PC nueva)

**Requisitos:** Node.js 18+ y Docker Desktop (o Docker Engine con `docker compose`) andando. No hace falta `npm install`.

```bash
git clone <url-del-repo> evita
cd evita/backend
npm run setup
```

`npm run setup`:
1. Si no existe `.env` en la raíz, lo crea a partir de `.env.example` con secretos al azar. Si ya existe, no lo toca.
2. Construye y levanta el stack `pgd-evita` (web, API, Postgres, Redis y MinIO) y espera a que todo esté sano.
3. Deja cargados los datos de prueba (el primer arranque con la base vacía corre la seed solo).
4. Muestra cómo entrar. La primera vez imprime la contraseña del admin; queda guardada en `.env` (`SEED_ADMIN_PASSWORD`).

Si no hay `.env` pero quedó la base de un arranque anterior, `setup` se detiene en vez de inventar secretos nuevos que no abrirían esa base: recuperá el `.env` anterior o empezá de cero.

**Cómo entrar:** http://localhost:8080 (panel en `/login`), usuario `admin@juegosevita.gob.ar` (o el `SEED_ADMIN_EMAIL` de `.env`).

**Credenciales del admin** (desde `backend/`):

| Comando | Qué hace |
| --- | --- |
| `npm run admin:credenciales` | Muestra el panel, el usuario y la contraseña (`SEED_ADMIN_PASSWORD` del `.env` de la raíz) y comprueba que la base la acepte. |
| `npm run admin:sync` | Pone en la base la contraseña del `.env` y suelta los bloqueos por intentos fallidos (límite por IP y por cuenta). Usalo si el panel responde "demasiados intentos". |
| `npm run setup -- --fresh` | Empieza de cero: **borra** base, Redis y archivos subidos (`docker compose down -v`), guarda el `.env` viejo como `.env.anterior-<fecha>` y crea uno nuevo. Pide escribir `borrar`. |

Cada arranque del backend alinea la contraseña del admin con `SEED_ADMIN_PASSWORD`, así que reconstruir (`docker compose up -d --build`) nunca deja afuera al admin. Para usar una contraseña de equipo, editá `SEED_ADMIN_PASSWORD` en el `.env` de la raíz (12 caracteres o más y sin palabras de plantilla como `password`, `secret`, `admin123`, `123456`, `example` o `change-me`: la lista completa está en `backend/src/common/security/forbidden-secrets.ts`; si no, el backend no arranca) y corré `docker compose up -d` en la raíz. El `.env` no está dentro del contenedor a propósito (`.dockerignore` lo excluye): Docker Compose lo lee en la raíz y pasa cada valor como variable de entorno.

**Un usuario por persona.** El sistema mantiene **una sola sesión por usuario**: si dos personas entran con la misma cuenta, el segundo inicio de sesión cierra el primero ("Cerramos tu sesión por seguridad porque se usó desde otro lugar"), y queda registrado como reuso de sesión en la auditoría. No compartan la cuenta del admin para trabajar al mismo tiempo. El admin crea un usuario para cada persona en **Panel → Usuarios** (`/admin/usuarios`) con el rol que corresponda y una contraseña de 12 caracteres o más; cada uno entra con el suyo. La cuenta del admin queda para administrar. Cada stack local tiene su propia base, así que los usuarios se crean en la máquina donde se van a usar (por ejemplo, la de la demo).

**Recargar los datos de prueba** (desde `backend/`):

| Comando | Qué hace |
| --- | --- |
| `npm run db:demo` | Aplica migraciones, corre la seed completa y limpia la caché de estadísticas. Se puede repetir. |
| `npm run db:demo:reset` | Igual, pero antes **borra toda la base** (pide confirmación; `npm run db:demo:reset -- --yes` no pregunta). |
| `npm run db:demo:coloquio` | **Semilla del coloquio final.** Reconstruye la imagen, **borra todo** (base completa, usuarios incluidos, y los archivos de MinIO) y carga de nuevo: la seed de arriba más 6 disciplinas y 18 categorías nuevas, las fotos de las sedes, 12 noticias oficiales (formosa.gob.ar y Agenfor, con enlace al original), más de 1000 deportistas en 34 localidades para el mapa y 540 respuestas en la encuesta publicada. Pide escribir `borrar` (`-- --yes` no pregunta). Siempre carga los mismos datos. |
| `npm run db:studio:docker` | Abre Prisma Studio contra la base de Docker (requiere `npm install` en `backend/`). |

Apagar: `docker compose down` en la raíz (los datos quedan en los volúmenes).

> Los comandos `db:migrate`, `db:seed`, `db:studio` y `db:reset` siguen apuntando a `backend/.env` (el entorno de desarrollo de la guía de abajo), no al stack Docker.

## 📋 Requisitos Previos

Asegúrate de tener instalados los siguientes programas en tu sistema:
- [Node.js](https://nodejs.org/) (Versión 18 o superior recomendada)
- [npm](https://www.npmjs.com/) (Viene incluido con Node.js)
- [Docker y Docker Compose](https://www.docker.com/) (Para levantar la base de datos y otros servicios)

---

## 🚀 Guía de Inicio Rápido (Local)

### 1. Levantar la Infraestructura (Base de Datos, Redis, MinIO)

El backend requiere de PostgreSQL, Redis y MinIO para funcionar. Puedes levantar estos servicios fácilmente utilizando Docker Compose.

1. Abre una terminal.
2. Navega al directorio del backend:
   ```bash
   cd backend
   ```
3. Ejecuta el entorno de desarrollo con Docker Compose:
   ```bash
   docker compose -f docker-compose.dev.yml up -d
   ```
   *Esto descargará las imágenes necesarias (si es la primera vez) e iniciará los contenedores en segundo plano.*

### 2. Configurar e Iniciar el Backend

Con la infraestructura lista, el siguiente paso es preparar y levantar el servidor backend.

1. Estando aún en el directorio `backend`, instala las dependencias:
   ```bash
   npm install
   ```
2. Configura las variables de entorno. Haz una copia del archivo de ejemplo:
   ```bash
   # En Windows (PowerShell/CMD):
   copy .env.example .env
   # En Linux/Git Bash:
   cp .env.example .env
   ```
   *(Revisa el archivo `.env` creado por si necesitas ajustar algún valor, aunque los valores por defecto del `.env.example` deberían coincidir con los de `docker-compose.dev.yml`).*

3. Ejecuta las migraciones de Prisma para crear la estructura de la base de datos:
   ```bash
   npm run db:migrate
   ```
4. *(Opcional)* Si deseas poblar la base de datos con datos de prueba, ejecuta:
   ```bash
   npm run db:seed
   ```
5. Inicia el servidor backend en modo desarrollo:
   ```bash
   npm run start:dev
   ```
   *El backend estará disponible (generalmente en `http://localhost:3000`).*

### 3. Configurar e Iniciar el Frontend

Abre **otra ventana de la terminal** (para dejar corriendo el backend en la anterior).

1. Navega al directorio del frontend desde la raíz del proyecto:
   ```bash
   cd frontend
   ```
2. Instala las dependencias:
   ```bash
   npm install
   ```
3. Configura las variables de entorno. Haz una copia del archivo de ejemplo:
   ```bash
   # En Windows (PowerShell/CMD):
   copy .env.example .env
   # En Linux/Git Bash:
   cp .env.example .env
   ```
4. Inicia el servidor de desarrollo de Vite:
   ```bash
   npm run dev
   ```
   *El frontend estará disponible (generalmente en `http://localhost:5173`).*

---

## 🛠 Comandos Útiles

**Backend:**
- `npm run db:studio` - Abre la interfaz gráfica de Prisma para explorar la base de datos.
- `npm run lint` - Ejecuta el linter (ESLint).
- `npm run format` - Ejecuta el formateador de código (Prettier).

**Frontend:**
- `npm run build` - Construye la aplicación para producción.
- `npm run lint` - Ejecuta el linter (oxlint).

## 🛑 Detener el Entorno

Para detener el servidor backend y frontend, simplemente presiona `Ctrl + C` en sus respectivas terminales.

Para detener los contenedores de Docker (bases de datos, etc.), navega al directorio `backend` y ejecuta:
```bash
docker compose -f docker-compose.dev.yml down
```

---

## 👥 Autores

- Ayala, Santiago Tomás
- Colman, Máximo Javier Alexis
- Pereyra Roman, Ramiro
- Zigarán, Lucas Natanael
