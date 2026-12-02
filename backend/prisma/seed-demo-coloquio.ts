// ===========================================
// Final colloquium demo seed — wipes everything and reloads it
// ===========================================
//
// Use (from backend/, against the Docker stack):  npm run db:demo:coloquio
//
// Unlike seed.ts (idempotent upserts that respect what was edited from the
// panel), this script starts from zero:
//
//   1. checks MinIO is reachable (before deleting anything);
//   2. TRUNCATEs every table except `_prisma_migrations` — users included;
//   3. empties the file bucket (venue and news photos, DNI scans...), since
//      every object it held belonged to a row that no longer exists;
//   4. runs the regular seed (seed.ts) as the base: admin, geography,
//      disciplines, categories, venues, calendar, teams, competitions and the
//      survey draft;
//   5. adds the colloquium data: new disciplines and categories, the venue
//      photos, official news, more than 1000 athletes for the participation
//      map, and more than 500 survey answers on the published survey.
//
// Athletes and DNIs are fake (DNI range 92.000.000+), generated with a fixed
// seed, so two runs load the same people. The news are real articles from
// official sites, linked rather than copied (see seed-demo-coloquio.data.ts).
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import * as Minio from 'minio';
import { InscriptionStatus, Prisma, Sex } from '@prisma/client';
import {
  MAPA_APELLIDOS,
  MAPA_NOMBRES_F,
  MAPA_NOMBRES_M,
  crearAzar,
  main as sembrarBase,
  nacimientoParaEdad,
  prisma,
  type Azar,
} from './seed';
import { generarRespuestasDeEncuesta } from './seed-survey-responses';
import {
  APODOS_DE_EQUIPO,
  CATEGORIAS_NUEVAS,
  DISCIPLINAS_NUEVAS,
  FOTOS_DE_SEDES,
  ICONOS_BASE,
  LOCALIDADES_PONDERADAS,
  NOTICIAS_OFICIALES,
  type CategoriaNueva,
} from './seed-demo-coloquio.data';

const SEMILLA = 20261202;
const DNI_BASE = 92_000_000;
const RESPUESTAS_DE_ENCUESTA = 540;
const LOTE = 500;
const DIA_MS = 86_400_000;

const MOTIVOS_DE_RECHAZO = [
  'Falta el certificado médico',
  'La foto del DNI no se lee',
  'Falta la autorización firmada por el adulto responsable',
];

const TIPOS_DE_IMAGEN: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

// -------------------------------------------------
// Files (MinIO)
// -------------------------------------------------

type Archivos = { client: Minio.Client; bucket: string };

function conectarArchivos(): Archivos {
  const accessKey = process.env.MINIO_ACCESS_KEY;
  const secretKey = process.env.MINIO_SECRET_KEY;
  if (!accessKey || !secretKey) {
    throw new Error(
      'Faltan MINIO_ACCESS_KEY / MINIO_SECRET_KEY: corré la semilla dentro del contenedor (npm run db:demo:coloquio).',
    );
  }
  return {
    client: new Minio.Client({
      endPoint: process.env.MINIO_ENDPOINT || 'localhost',
      port: Number(process.env.MINIO_PORT || 9000),
      useSSL: process.env.MINIO_USE_SSL === 'true',
      accessKey,
      secretKey,
    }),
    bucket: process.env.MINIO_BUCKET || 'juegos-evita',
  };
}

/** Deletes every object in the bucket. Returns how many were deleted. */
async function vaciarArchivos({ client, bucket }: Archivos): Promise<number> {
  if (!(await client.bucketExists(bucket))) {
    // A new bucket is private by default; the backend checks it on start.
    await client.makeBucket(bucket);
    return 0;
  }
  const nombres: string[] = [];
  for await (const objeto of client.listObjectsV2(bucket, '', true)) {
    const nombre = (objeto as { name?: string }).name;
    if (nombre) nombres.push(nombre);
  }
  for (let i = 0; i < nombres.length; i += 1000) {
    await client.removeObjects(bucket, nombres.slice(i, i + 1000));
  }
  return nombres.length;
}

/** `prisma/demo-assets`, whether this runs as TS (prisma/) or compiled (dist/prisma/). */
function carpetaDeRecursos(): string {
  const candidatas = [
    join(__dirname, 'demo-assets'),
    join(__dirname, '..', '..', 'prisma', 'demo-assets'),
  ];
  const carpeta = candidatas.find((c) => existsSync(c));
  if (!carpeta) {
    throw new Error(
      `No se encontró prisma/demo-assets (buscado en ${candidatas.join(', ')})`,
    );
  }
  return carpeta;
}

// -------------------------------------------------
// Database
// -------------------------------------------------

/** TRUNCATE of every table but the migrations one. Returns the table count. */
async function vaciarBase(): Promise<number> {
  const tablas = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tablas.length === 0) {
    throw new Error('La base no tiene tablas: corré las migraciones antes.');
  }
  // The names come from the catalog, not from input; quoted anyway.
  const lista = tablas
    .map(({ tablename }) => `"${tablename.replace(/"/g, '""')}"`)
    .join(', ');
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${lista} RESTART IDENTITY CASCADE`,
  );
  return tablas.length;
}

async function subirFotosDeSedes(archivos: Archivos): Promise<void> {
  const carpeta = join(carpetaDeRecursos(), 'sedes');
  for (const { venueId, archivo } of FOTOS_DE_SEDES) {
    const extension = extname(archivo).toLowerCase();
    const tipo = TIPOS_DE_IMAGEN[extension];
    if (!tipo) throw new Error(`Formato de foto no soportado: ${archivo}`);
    const contenido = readFileSync(join(carpeta, archivo));
    // Same key shape the panel upload writes: venues/<id>/<uuid>-foto.<ext>
    const clave = `venues/${venueId}/${randomUUID()}-foto${extension === '.jpeg' ? '.jpg' : extension}`;
    await archivos.client.putObject(
      archivos.bucket,
      clave,
      contenido,
      contenido.length,
      { 'Content-Type': tipo, 'Content-Disposition': 'attachment' },
    );
    await prisma.venue.update({
      where: { id: venueId },
      data: { imageKey: clave },
    });
  }
}

async function sembrarCatalogo() {
  for (const [name, icon] of Object.entries(ICONOS_BASE)) {
    await prisma.discipline.update({ where: { name }, data: { icon } });
  }
  for (const disciplina of DISCIPLINAS_NUEVAS) {
    await prisma.discipline.create({ data: disciplina });
  }
  const disciplinas = new Map(
    (await prisma.discipline.findMany()).map((d) => [d.name, d]),
  );

  const categorias: Array<{ id: string; def: CategoriaNueva }> = [];
  for (const def of CATEGORIAS_NUEVAS) {
    const disciplina = disciplinas.get(def.disciplina);
    if (!disciplina) throw new Error(`Falta la disciplina ${def.disciplina}`);
    const creada = await prisma.category.create({
      data: {
        disciplineId: disciplina.id,
        name: def.name,
        minAge: def.minAge,
        maxAge: def.maxAge,
        sex: def.sex,
      },
    });
    categorias.push({ id: creada.id, def });
  }
  return { disciplinas, categorias };
}

/** "Título de la nota" → "titulo-de-la-nota" (unique within the list). */
function slugDe(titulo: string): string {
  return titulo
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function sembrarNoticias(): Promise<number> {
  // The base seed loads three invented news; the official ones replace them.
  await prisma.news.deleteMany({});
  for (const nota of NOTICIAS_OFICIALES) {
    await prisma.news.create({
      data: {
        title: nota.title,
        slug: slugDe(nota.title),
        // For an external note `content` is the summary, like the portal sync.
        content: nota.summary,
        excerpt: nota.summary,
        imageKey: nota.imageUrl,
        isPublished: true,
        // Noon in Formosa (UTC-3), so the date never shifts a day.
        publishedAt: new Date(`${nota.publishedAt}T12:00:00-03:00`),
        sourceUrl: nota.sourceUrl,
        sourceName: nota.sourceName,
        isExternal: true,
      },
    });
  }
  return NOTICIAS_OFICIALES.length;
}

// -------------------------------------------------
// Athletes for the participation map
// -------------------------------------------------

function elegirLocalidad(azar: Azar) {
  const total = LOCALIDADES_PONDERADAS.reduce((s, l) => s + l.peso, 0);
  let tiro = azar.siguiente() * total;
  for (const l of LOCALIDADES_PONDERADAS) {
    tiro -= l.peso;
    if (tiro <= 0) return l;
  }
  return LOCALIDADES_PONDERADAS[LOCALIDADES_PONDERADAS.length - 1];
}

async function sembrarAtletas(
  catalogo: Awaited<ReturnType<typeof sembrarCatalogo>>,
  adminId: string,
) {
  const azar = crearAzar(SEMILLA);
  const ahora = Date.now();
  let dni = DNI_BASE;

  const participantes: Prisma.ParticipantCreateManyInput[] = [];
  const equipos: Prisma.TeamCreateManyInput[] = [];
  const miembros: Prisma.TeamMemberCreateManyInput[] = [];
  const inscripciones: Prisma.InscriptionCreateManyInput[] = [];

  /** Dates and reviewer of an inscription in `estado`, created `dias` ago. */
  const trazabilidad = (estado: InscriptionStatus, dias: number) => {
    const creada = new Date(ahora - dias * DIA_MS);
    const revisada = new Date(
      Math.min(ahora, creada.getTime() + azar.entero(1, 6) * DIA_MS),
    );
    const revisor =
      estado === InscriptionStatus.PENDIENTE
        ? {}
        : { reviewedById: adminId, reviewedAt: revisada };
    const aprobacion =
      estado === InscriptionStatus.APROBADA
        ? { approvedById: adminId, approvedAt: revisada }
        : {};
    const rechazo =
      estado === InscriptionStatus.RECHAZADA
        ? { rejectionNote: azar.elegir(MOTIVOS_DE_RECHAZO) }
        : {};
    return { createdAt: creada, ...revisor, ...aprobacion, ...rechazo };
  };

  const nuevaPersona = (
    def: CategoriaNueva,
    lugar: { locality: string; department: string },
    creada: Date,
  ) => {
    const sexo =
      def.sex === Sex.MIXTO
        ? azar.siguiente() < 0.5
          ? Sex.FEMENINO
          : Sex.MASCULINO
        : def.sex;
    const persona: Prisma.ParticipantCreateManyInput = {
      id: randomUUID(),
      dni: String(dni++),
      firstName: azar.elegir(
        sexo === Sex.FEMENINO ? MAPA_NOMBRES_F : MAPA_NOMBRES_M,
      ),
      lastName: `${azar.elegir(MAPA_APELLIDOS)} ${azar.elegir(MAPA_APELLIDOS)}`,
      // Age inside the category: from minAge + 1 to maxAge (the birthday
      // may still be ahead, so the age reached can be one less).
      birthDate: nacimientoParaEdad(
        azar,
        azar.entero(def.minAge + 1, def.maxAge),
      ),
      sex: sexo,
      locality: lugar.locality,
      department: lugar.department,
      createdAt: creada,
    };
    participantes.push(persona);
    return persona;
  };

  for (const { id: categoryId, def } of catalogo.categorias) {
    const disciplina = catalogo.disciplinas.get(def.disciplina)!;

    // Individual sports: one inscription per athlete, mostly approved.
    for (let i = 0; i < (def.atletas ?? 0); i++) {
      const r = azar.siguiente();
      const estado =
        r < 0.05
          ? InscriptionStatus.RECHAZADA
          : r < 0.12
            ? InscriptionStatus.PENDIENTE
            : r < 0.2
              ? InscriptionStatus.REVISADA
              : InscriptionStatus.APROBADA;
      const datos = trazabilidad(estado, azar.entero(5, 120));
      const persona = nuevaPersona(def, elegirLocalidad(azar), datos.createdAt);
      inscripciones.push({
        participantId: persona.id!,
        categoryId,
        status: estado,
        qrCode: `COLOQUIO-${persona.dni}`,
        createdById: adminId,
        ...datos,
      });
    }

    // Team sports: N teams from different towns, each with a full roster.
    if (!def.equipos) continue;
    const titulares = disciplina.titulares ?? 0;
    const maxSuplentes = disciplina.maxSuplentes ?? 0;
    if (titulares === 0) {
      throw new Error(`${def.disciplina} no tiene configurado el plantel`);
    }
    const lugares = new Set<string>();
    const apodos = new Set<string>();
    while (lugares.size < def.equipos) {
      const lugar = elegirLocalidad(azar);
      if (lugares.has(lugar.locality)) continue;
      lugares.add(lugar.locality);

      let apodo = azar.elegir(APODOS_DE_EQUIPO);
      while (apodos.has(apodo)) apodo = azar.elegir(APODOS_DE_EQUIPO);
      apodos.add(apodo);

      const r = azar.siguiente();
      const estado =
        r < 0.08
          ? InscriptionStatus.PENDIENTE
          : r < 0.18
            ? InscriptionStatus.REVISADA
            : InscriptionStatus.APROBADA;
      const datos = trazabilidad(estado, azar.entero(10, 100));

      const teamId = randomUUID();
      equipos.push({
        id: teamId,
        name: `${apodo} de ${lugar.locality}`,
        disciplineId: disciplina.id,
        categoryId,
        locality: lugar.locality,
        department: lugar.department,
        createdAt: datos.createdAt,
      });

      const plantel =
        titulares + azar.entero(Math.min(2, maxSuplentes), maxSuplentes);
      for (let j = 0; j < plantel; j++) {
        const persona = nuevaPersona(def, lugar, datos.createdAt);
        miembros.push({
          teamId,
          participantId: persona.id!,
          shirtNumber: j + 1,
          isCaptain: j === 0,
          isSubstitute: j >= titulares,
        });
        inscripciones.push({
          participantId: persona.id!,
          categoryId,
          teamId,
          status: estado,
          qrCode: `COLOQUIO-${persona.dni}`,
          createdById: adminId,
          ...datos,
        });
      }
    }
  }

  const enLotes = async <T>(
    filas: T[],
    crear: (lote: T[]) => Promise<unknown>,
  ) => {
    for (let i = 0; i < filas.length; i += LOTE)
      await crear(filas.slice(i, i + LOTE));
  };
  await enLotes(participantes, (data) =>
    prisma.participant.createMany({ data }),
  );
  await enLotes(equipos, (data) => prisma.team.createMany({ data }));
  await enLotes(miembros, (data) => prisma.teamMember.createMany({ data }));
  await enLotes(inscripciones, (data) =>
    prisma.inscription.createMany({ data }),
  );

  return { participantes: participantes.length, equipos: equipos.length };
}

// -------------------------------------------------
// Main
// -------------------------------------------------

async function sembrarColoquio() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      '❌ La semilla del coloquio BORRA toda la base y los archivos: no corre con NODE_ENV=production.',
    );
  }

  console.log(
    '🎓 Semilla del coloquio final: se borra todo y se carga de nuevo\n',
  );

  // MinIO first: if it is not reachable, nothing has been deleted yet.
  const archivos = conectarArchivos();
  await archivos.client.bucketExists(archivos.bucket);

  const tablas = await vaciarBase();
  console.log(`  🧹 Base vacía (${tablas} tablas)`);
  const objetos = await vaciarArchivos(archivos);
  console.log(`  🧹 Archivos borrados: ${objetos}\n`);

  await sembrarBase();
  console.log('\n🎓 Datos del coloquio');

  const admin = await prisma.user.findFirstOrThrow({
    where: { role: 'SUPER_ADMIN' },
    select: { id: true },
  });

  const catalogo = await sembrarCatalogo();
  console.log(
    `  ✅ ${DISCIPLINAS_NUEVAS.length} disciplinas y ${catalogo.categorias.length} categorías nuevas`,
  );

  await subirFotosDeSedes(archivos);
  console.log(`  ✅ Fotos de las ${FOTOS_DE_SEDES.length} sedes`);

  console.log(`  ✅ ${await sembrarNoticias()} noticias oficiales`);

  const atletas = await sembrarAtletas(catalogo, admin.id);
  console.log(
    `  ✅ ${atletas.participantes} deportistas nuevos (${atletas.equipos} equipos)`,
  );

  await generarRespuestasDeEncuesta(prisma, {
    cantidad: RESPUESTAS_DE_ENCUESTA,
    publicar: true,
  });

  const [participantes, enElMapa, respuestas] = await Promise.all([
    prisma.participant.count(),
    prisma.participant.count({
      where: {
        inscriptions: {
          some: { status: { not: InscriptionStatus.RECHAZADA } },
        },
      },
    }),
    prisma.surveyResponse.count(),
  ]);

  console.log('\n🎉 Semilla del coloquio cargada');
  console.log(
    `   Deportistas: ${participantes} (${enElMapa} cuentan en el mapa de participación)`,
  );
  console.log(
    `   Respuestas de la encuesta: ${respuestas} (encuesta publicada)`,
  );
  console.log(
    `   Noticias: ${NOTICIAS_OFICIALES.length} (las fotos se ven con internet)`,
  );
  console.log(
    '   Usuarios: sólo el admin. Creá uno por persona en Panel → Usuarios.',
  );
}

if (require.main === module) {
  sembrarColoquio()
    .then(() => prisma.$disconnect())
    .then(() => process.exit(0))
    .catch(async (e) => {
      console.error('❌ Semilla del coloquio:', e);
      await prisma.$disconnect().catch(() => undefined);
      process.exit(1);
    });
}
