// ===========================================
// E2E — DNI obligatorio antes de inscribir (staging)
// ===========================================
//
// El DNI (frente y dorso) se sube ANTES de enviar la inscripción, a una zona de
// paso (`POST /documents/staging`), y el alta lo reclama con un token firmado.
// Este spec cubre las dos puntas:
//
//   · la subida: formato, tamaño y contenido se validan como en cualquier
//     documento, y lo que sale es un token opaco;
//   · el consumo: sin token, con token vencido, falsificado o ajeno el alta
//     responde 400 en español nombrando a la persona; con tokens válidos crea
//     las filas `Document` en la misma transacción y borra el staging.
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { Sex } from '@prisma/client';

import { DocumentsController } from '../src/modules/documents/documents.controller';
import { DocumentsService } from '../src/modules/documents/documents.service';
import { FileSignaturePipe } from '../src/modules/documents/file-signature.pipe';
import { MinioService } from '../src/modules/documents/minio.service';
import {
  DniStagingService,
  STAGING_TTL_MS,
} from '../src/modules/documents/dni-staging.service';
import { DniStagingScheduler } from '../src/modules/documents/dni-staging.scheduler';
import { InscriptionsService } from '../src/modules/inscriptions/inscriptions.service';
import { TeamInscriptionsService } from '../src/modules/inscriptions/team-inscriptions.service';
import { INSCRIPTION_PROVIDERS } from '../src/modules/inscriptions/inscriptions.providers';
import type {
  CreateInscriptionDto,
  CreateTeamInscriptionDto,
} from '../src/modules/inscriptions/dto';
import { PrismaService } from '../src/database/prisma.service';
import { ALCANCE_PROVINCIAL, ScopeService } from '../src/common/scope';
import { crearDniStaging, SECRETO_DE_PRUEBA } from './mocks/dni-staging';

jest.mock('qrcode', () => ({
  toDataURL: (texto: string) =>
    Promise.resolve(
      `data:image/png;base64,${Buffer.from(texto).toString('base64')}`,
    ),
}));

const USUARIO = 'u-documentos';

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]),
  Buffer.alloc(16),
]);
const EXE = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(32)]);

// -------------------------------------------------
// Subida: POST /documents/staging
// -------------------------------------------------
describe('POST /documents/staging', () => {
  let app: INestApplication<App>;
  let dni: ReturnType<typeof crearDniStaging>;

  beforeEach(async () => {
    dni = crearDniStaging();
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [DocumentsController],
      providers: [
        ScopeService,
        DocumentsService,
        FileSignaturePipe,
        dni.provider,
        { provide: MinioService, useValue: dni.minio },
        { provide: PrismaService, useValue: {} },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use((req: { user?: unknown }, _res: unknown, next: () => void) => {
      req.user = {
        sub: USUARIO,
        email: 'delegado@juegosevita.gob.ar',
        role: 'DELEGADO',
        type: 'access',
      };
      next();
    });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const subir = (
    contenido: Buffer,
    nombre: string,
    contentType: string,
    documentType = 'DNI_FRENTE',
  ) =>
    request(app.getHttpServer())
      .post('/documents/staging')
      .field('documentType', documentType)
      .attach('file', contenido, { filename: nombre, contentType });

  it('guarda en staging/ y devuelve un token opaco, sin la clave del objeto', async () => {
    const res = await subir(PNG, 'dni.png', 'image/png').expect(201);

    expect(res.body.stagingToken).toEqual(expect.any(String));
    expect(res.body.documentType).toBe('DNI_FRENTE');
    expect(res.body.originalName).toBe('dni.png');
    expect(new Date(res.body.expiresAt).getTime()).toBeGreaterThan(Date.now());
    expect(JSON.stringify(res.body)).not.toContain('staging/');
    expect(dni.minio.uploadFile.mock.calls[0][1]).toBe('staging');
  });

  it('rechaza un contenido que no es PDF/PNG/JPEG aunque diga ser PNG: 400', async () => {
    const res = await subir(EXE, 'dni.png', 'image/png').expect(400);

    expect(res.body.message).toMatch(/no corresponde/);
    expect(dni.minio.uploadFile).not.toHaveBeenCalled();
  });

  it('rechaza una extensión que no coincide con el contenido: 400', async () => {
    await subir(PNG, 'dni.pdf', 'application/pdf').expect(400);
    expect(dni.minio.uploadFile).not.toHaveBeenCalled();
  });

  it('rechaza un archivo de más de 5 MB: 422', async () => {
    const grande = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024 + 10)]);
    await subir(grande, 'dni.png', 'image/png').expect(422);
    expect(dni.minio.uploadFile).not.toHaveBeenCalled();
  });

  it('por acá sólo entra el DNI: una ficha médica es 400', async () => {
    await subir(PNG, 'ficha.png', 'image/png', 'CERTIFICADO_MEDICO').expect(
      400,
    );
    expect(dni.minio.uploadFile).not.toHaveBeenCalled();
  });

  it('sin archivo: 422 (igual que la subida normal)', async () => {
    await request(app.getHttpServer())
      .post('/documents/staging')
      .field('documentType', 'DNI_FRENTE')
      .expect(422);
  });
});

// -------------------------------------------------
// Consumo: alta individual
// -------------------------------------------------
const CATEGORIA = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Sub-14 Masculino',
  minAge: 12,
  maxAge: 14,
  sex: 'MASCULINO',
  isActive: true,
  discipline: { id: 'd1', name: 'Fútbol' },
};

const ALTA: CreateInscriptionDto = {
  dni: '48123456',
  firstName: 'Juan',
  lastName: 'Pérez',
  birthDate: `${new Date().getFullYear() - 13}-05-15`,
  sex: Sex.MASCULINO,
  locality: 'Clorinda',
  department: 'Pilcomayo',
  categoryId: CATEGORIA.id,
};

function crearPrisma(opciones: { fallarInscripcion?: Error } = {}) {
  const participantes: Array<Record<string, any>> = [];
  const documentos: Array<Record<string, any>> = [];
  const inscripciones: Array<Record<string, any>> = [];

  const api = {
    participant: {
      findFirst: jest.fn(({ where }: { where: { dni: string } }) =>
        Promise.resolve(participantes.find((p) => p.dni === where.dni) ?? null),
      ),
      create: jest.fn(({ data }: { data: Record<string, any> }) => {
        const fila = { id: `p${participantes.length + 1}`, ...data };
        participantes.push(fila);
        return Promise.resolve(fila);
      }),
    },
    inscription: {
      findUnique: jest.fn(() => Promise.resolve(null)),
      create: jest.fn(({ data }: { data: Record<string, any> }) => {
        if (opciones.fallarInscripcion) {
          return Promise.reject(opciones.fallarInscripcion);
        }
        const fila = { id: `i${inscripciones.length + 1}`, ...data };
        inscripciones.push(fila);
        return Promise.resolve({ ...fila, category: CATEGORIA });
      }),
    },
    document: {
      updateMany: jest.fn(() => Promise.resolve({ count: 0 })),
      createMany: jest.fn(({ data }: { data: Array<Record<string, any>> }) => {
        documentos.push(...data);
        return Promise.resolve({ count: data.length });
      }),
    },
  };

  return {
    ...api,
    category: { findUnique: jest.fn(() => Promise.resolve(CATEGORIA)) },
    $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => {
      const respaldo = {
        p: [...participantes],
        d: [...documentos],
        i: [...inscripciones],
      };
      try {
        return await cb(api);
      } catch (error) {
        participantes.splice(0, participantes.length, ...respaldo.p);
        documentos.splice(0, documentos.length, ...respaldo.d);
        inscripciones.splice(0, inscripciones.length, ...respaldo.i);
        throw error;
      }
    }),
    _participantes: participantes,
    _documentos: documentos,
  };
}

describe('Alta individual — DNI obligatorio', () => {
  let dni: ReturnType<typeof crearDniStaging>;

  beforeEach(() => {
    dni = crearDniStaging();
  });

  const crear = async (
    prisma: ReturnType<typeof crearPrisma>,
    dto: CreateInscriptionDto,
  ) => {
    const modulo = await Test.createTestingModule({
      providers: [
        ...INSCRIPTION_PROVIDERS,
        dni.provider,
        ScopeService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    return modulo
      .get(InscriptionsService)
      .create(dto, USUARIO, ALCANCE_PROVINCIAL);
  };

  it('sin ningún token: 400 en español que nombra a la persona y no toca la base', async () => {
    const prisma = crearPrisma();

    const error = await crear(prisma, ALTA).catch((e: Error) => e);

    expect(error).toMatchObject({ status: 400 });
    const mensaje = (error as Error).message;
    expect(mensaje).toContain('Falta el DNI (frente) de Juan Pérez');
    expect(mensaje).toContain('Falta el DNI (dorso) de Juan Pérez');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('con un solo lado: nombra el que falta', async () => {
    const prisma = crearPrisma();
    const { dniFrenteToken } = dni.tokens(USUARIO);

    await expect(crear(prisma, { ...ALTA, dniFrenteToken })).rejects.toThrow(
      'Falta el DNI (dorso) de Juan Pérez',
    );
  });

  it('un token falsificado (firma que no es nuestra): 400 sin exponer el token', async () => {
    const prisma = crearPrisma();
    const { dniFrenteToken, dniDorsoToken } = dni.tokens(USUARIO);
    const falso = dniFrenteToken.replace(/\.[^.]+$/, '.firma-inventada');

    const error = await crear(prisma, {
      ...ALTA,
      dniFrenteToken: falso,
      dniDorsoToken,
    }).catch((e: Error) => e);

    expect((error as Error).message).toContain(
      'El DNI (frente) de Juan Pérez no es válido o venció',
    );
    expect((error as Error).message).not.toContain(falso);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('un token con el contenido alterado (otra clave de objeto) no pasa la firma', async () => {
    const prisma = crearPrisma();
    const { dniFrenteToken, dniDorsoToken } = dni.tokens(USUARIO);
    const [cuerpo, firma] = dniFrenteToken.split('.');
    const payload = JSON.parse(Buffer.from(cuerpo, 'base64url').toString());
    payload.k = 'staging/de-otra-persona.png';
    const alterado = `${Buffer.from(JSON.stringify(payload)).toString('base64url')}.${firma}`;

    await expect(
      crear(prisma, { ...ALTA, dniFrenteToken: alterado, dniDorsoToken }),
    ).rejects.toThrow('no es válido o venció');
  });

  it('un token vencido: 400', async () => {
    const prisma = crearPrisma();
    const vencido = dni.token('DNI_FRENTE', USUARIO, { vence: Date.now() - 1 });
    const { dniDorsoToken } = dni.tokens(USUARIO);

    await expect(
      crear(prisma, { ...ALTA, dniFrenteToken: vencido, dniDorsoToken }),
    ).rejects.toThrow('El DNI (frente) de Juan Pérez no es válido o venció');
  });

  it('un token de otro usuario: 400', async () => {
    const prisma = crearPrisma();
    const ajeno = dni.tokens('otro-usuario');

    await expect(crear(prisma, { ...ALTA, ...ajeno })).rejects.toThrow(
      'no es válido o venció',
    );
  });

  it('el token del dorso no sirve como frente: 400', async () => {
    const prisma = crearPrisma();
    const { dniDorsoToken } = dni.tokens(USUARIO);

    await expect(
      crear(prisma, {
        ...ALTA,
        dniFrenteToken: dniDorsoToken,
        dniDorsoToken: dni.tokens(USUARIO).dniDorsoToken,
      }),
    ).rejects.toThrow('El DNI (frente) de Juan Pérez no es válido');
  });

  it('un token cuyo archivo ya no está en staging (usado o barrido): 400', async () => {
    const prisma = crearPrisma();
    const tokens = dni.tokens(USUARIO);
    dni.objetos.clear();

    await expect(crear(prisma, { ...ALTA, ...tokens })).rejects.toThrow(
      'venció o ya se usó',
    );
  });

  it('con los dos tokens válidos: crea la inscripción y las dos filas Document PENDIENTE', async () => {
    const prisma = crearPrisma();

    const res = await crear(prisma, { ...ALTA, ...dni.tokens(USUARIO) });

    expect(res.qrCode).toMatch(/^EVITA-/);
    expect(prisma._documentos).toHaveLength(2);
    expect(prisma._documentos.map((d) => d.documentType).sort()).toEqual([
      'DNI_DORSO',
      'DNI_FRENTE',
    ]);
    for (const doc of prisma._documentos) {
      expect(doc).toMatchObject({
        participantId: 'p1',
        status: 'PENDIENTE',
        mimeType: 'image/png',
      });
      expect(doc.fileKey).toMatch(/^participants\/inscripciones\//);
    }
  });

  it('al confirmar el alta se borra el staging y quedan sólo los objetos definitivos', async () => {
    const prisma = crearPrisma();

    await crear(prisma, { ...ALTA, ...dni.tokens(USUARIO) });

    const claves = [...dni.objetos.keys()];
    expect(claves.filter((k) => k.startsWith('staging/'))).toEqual([]);
    expect(
      claves.filter((k) => k.startsWith('participants/inscripciones/')),
    ).toHaveLength(2);
  });

  it('la clave definitiva no lleva el DNI de la persona', async () => {
    const prisma = crearPrisma();

    await crear(prisma, { ...ALTA, ...dni.tokens(USUARIO) });

    expect([...dni.objetos.keys()].join(' ')).not.toContain(ALTA.dni);
  });

  it('el mismo token no se puede reutilizar para un segundo alta: 400', async () => {
    const prisma = crearPrisma();
    const tokens = dni.tokens(USUARIO);

    await crear(prisma, { ...ALTA, ...tokens });

    await expect(
      crear(prisma, { ...ALTA, dni: '48123457', ...tokens }),
    ).rejects.toThrow('venció o ya se usó');
  });

  it('si la transacción falla: sin Document, copias definitivas borradas y staging intacto para reintentar', async () => {
    const prisma = crearPrisma({ fallarInscripcion: new Error('boom') });
    const tokens = dni.tokens(USUARIO);

    await expect(crear(prisma, { ...ALTA, ...tokens })).rejects.toThrow('boom');

    expect(prisma._documentos).toHaveLength(0);
    expect(prisma._participantes).toHaveLength(0);
    const claves = [...dni.objetos.keys()];
    expect(claves.filter((k) => k.startsWith('staging/'))).toHaveLength(2);
    expect(claves.filter((k) => k.startsWith('participants/'))).toHaveLength(0);

    // El reintento con los mismos tokens funciona sin volver a subir nada.
    const sano = crearPrisma();
    await crear(sano, { ...ALTA, ...tokens });
    expect(sano._documentos).toHaveLength(2);
  });
});

// -------------------------------------------------
// Consumo: plantel
// -------------------------------------------------
describe('Alta de plantel — DNI de cada integrante', () => {
  const DISCIPLINA = {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Fútbol 11',
    type: 'EQUIPO',
    isActive: true,
    titulares: 2,
    maxSuplentes: 1,
  };
  const CAT = {
    id: CATEGORIA.id,
    name: 'Sub-14 Masculino',
    minAge: 12,
    maxAge: 14,
    sex: Sex.MASCULINO,
    isActive: true,
    disciplineId: DISCIPLINA.id,
  };

  const plantel = (
    dni: ReturnType<typeof crearDniStaging>,
    sinDni: number[] = [],
  ): CreateTeamInscriptionDto => ({
    disciplineId: DISCIPLINA.id,
    categoryId: CAT.id,
    teamName: 'Escuela 123',
    locality: 'Clorinda',
    department: 'Pilcomayo',
    members: [0, 1, 2].map((i) => ({
      dni: `4810000${i}`,
      firstName: `Jugador${i}`,
      lastName: 'Pérez',
      birthDate: `${new Date().getFullYear() - 13}-01-01`,
      sex: Sex.MASCULINO,
      locality: 'Clorinda',
      department: 'Pilcomayo',
      isSubstitute: i === 2,
      ...(sinDni.includes(i) ? {} : dni.tokens(USUARIO)),
    })),
  });

  const prisma = {
    discipline: { findUnique: jest.fn(() => Promise.resolve(DISCIPLINA)) },
    category: { findUnique: jest.fn(() => Promise.resolve(CAT)) },
    $transaction: jest.fn(() => Promise.reject(new Error('no debía llegar'))),
  };

  const servicio = async (dni: ReturnType<typeof crearDniStaging>) => {
    const modulo = await Test.createTestingModule({
      providers: [
        ...INSCRIPTION_PROVIDERS,
        dni.provider,
        ScopeService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    return modulo.get(TeamInscriptionsService);
  };

  it('un integrante sin DNI: 400 que lo nombra, y no se abre la transacción', async () => {
    const dni = crearDniStaging();
    const service = await servicio(dni);

    const error = await service
      .createTeam(plantel(dni, [1]), USUARIO, ALCANCE_PROVINCIAL)
      .catch((e: Error) => e);

    expect(error).toMatchObject({ status: 400 });
    const mensaje = (error as Error).message;
    expect(mensaje).toContain('Falta el DNI (frente) de Jugador1 Pérez');
    expect(mensaje).toContain('Falta el DNI (dorso) de Jugador1 Pérez');
    expect(mensaje).not.toContain('Jugador0');
    expect(mensaje).not.toContain('Jugador2');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('varios integrantes sin DNI: los nombra a todos en el orden del plantel', async () => {
    const dni = crearDniStaging();
    const service = await servicio(dni);

    const error = await service
      .createTeam(plantel(dni, [0, 2]), USUARIO, ALCANCE_PROVINCIAL)
      .catch((e: Error) => e);

    const mensaje = (error as Error).message;
    expect(mensaje.indexOf('Jugador0')).toBeLessThan(
      mensaje.indexOf('Jugador2'),
    );
    expect(mensaje).not.toContain('Jugador1');
  });

  it('dos integrantes con el mismo archivo de DNI: 400', async () => {
    const dni = crearDniStaging();
    const service = await servicio(dni);
    const dto = plantel(dni);
    dto.members[1].dniFrenteToken = dto.members[0].dniFrenteToken;

    await expect(
      service.createTeam(dto, USUARIO, ALCANCE_PROVINCIAL),
    ).rejects.toThrow('repite un archivo ya usado por otro DNI');
  });
});

// -------------------------------------------------
// Barrido
// -------------------------------------------------
describe('Barrido de staging', () => {
  it('borra los objetos de staging/ con más de 2 h y respeta los recientes y los definitivos', async () => {
    const dni = crearDniStaging();
    const ahora = Date.now();
    dni.objetos.set(
      'staging/viejo.png',
      new Date(ahora - STAGING_TTL_MS - 1000),
    );
    dni.objetos.set('staging/reciente.png', new Date(ahora - 60_000));
    dni.objetos.set(
      'participants/inscripciones/viejo-pero-definitivo.png',
      new Date(ahora - 10 * STAGING_TTL_MS),
    );

    const borrados = await dni.service.sweepExpired(ahora);

    expect(borrados).toBe(1);
    expect([...dni.objetos.keys()].sort()).toEqual([
      'participants/inscripciones/viejo-pero-definitivo.png',
      'staging/reciente.png',
    ]);
  });

  it('el scheduler corre una pasada y no tira si MinIO falla', async () => {
    const dni = crearDniStaging();
    dni.minio.listObjects.mockRejectedValueOnce(new Error('MinIO caído'));
    const scheduler = new DniStagingScheduler(dni.service, {
      get: () => 'test',
    } as never);

    await expect(scheduler.correr()).resolves.toBe(0);

    dni.objetos.set(
      'staging/viejo.png',
      new Date(Date.now() - 3 * STAGING_TTL_MS),
    );
    await expect(scheduler.correr()).resolves.toBe(1);
  });

  it('el timer no se arma en test', () => {
    const dni = crearDniStaging();
    const spy = jest.spyOn(global, 'setInterval');
    const scheduler = new DniStagingScheduler(dni.service, {
      get: (clave: string) => (clave === 'app.nodeEnv' ? 'test' : undefined),
    } as never);

    scheduler.onModuleInit();

    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

// El secreto de firma sale del de acceso: si cambia, los tokens viejos dejan de valer.
describe('Firma del token', () => {
  it('un token emitido con otro secreto no es válido', async () => {
    const dni = crearDniStaging();
    const otro = new DniStagingService(
      dni.minio as never,
      { get: () => `${SECRETO_DE_PRUEBA}-otro` } as never,
    );
    const tokens = dni.tokens(USUARIO);

    await expect(
      otro.verifyClaims(
        [{ firstName: 'Juan', lastName: 'Pérez', ...tokens }],
        USUARIO,
      ),
    ).rejects.toThrow('no es válido o venció');
  });
});
