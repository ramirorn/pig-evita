// ===========================================
// E2E — Flujo de sedes: desactivar/reactivar, edición y foto en el listado
// ===========================================
//
// Regresiones del reporte "al modificar sedes hay muchos errores":
//   · una sede desactivada y reactivada tiene que volver a `GET /venues?isActive=true`;
//   · editar nombre/localidad se refleja en el listado público;
//   · subir una foto cambia la `imageUrl` que sirve el listado público;
//   · el listado no se cachea por el navegador (`max-age` hacía que, aun con la
//     query invalidada, el panel y /sedes siguieran mostrando la copia vieja);
//   · las sedes del seed (id "de mano") se pueden editar;
//   · una sede con eventos del calendario se desactiva en vez de borrarse.
// Auth real; Prisma y MinIO en memoria.
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import request from 'supertest';
import { App } from 'supertest/types';

import { VenuesController } from '../src/modules/venues/venues.controller';
import { VenuesService } from '../src/modules/venues/venues.service';
import { ScopeService } from '../src/common/scope';
import { VenueImagesController } from '../src/modules/venues/venue-images.controller';
import { VenueImagesService } from '../src/modules/venues/venue-images.service';
import { ImageUploadInterceptor } from '../src/modules/images/image-upload.interceptor';
import { ImageSignaturePipe } from '../src/modules/images/image-signature.pipe';
import { MinioService } from '../src/modules/documents/minio.service';
import { PrismaService } from '../src/database/prisma.service';
import { JwtStrategy } from '../src/modules/auth/strategies';
import { JwtAuthGuard } from '../src/modules/auth/guards';
import { RolesGuard } from '../src/common/guards';
import {
  TransformInterceptor,
  CacheControlInterceptor,
} from '../src/common/interceptors';
import { Role } from '../src/common/constants';
import { ACCESS_SIGN_OPTIONS } from './mocks/jwt-test';

const ACCESS_SECRET = 'test-access-secret-de-mas-de-32-caracteres';
const CONFIG: Record<string, unknown> = {
  'app.nodeEnv': 'test',
  'jwt.accessSecret': ACCESS_SECRET,
};

/** Id del seed: Postgres lo acepta, `IsUUID`/`ParseUUIDPipe` estrictos no. */
const SEDE_SEED = '11111111-1111-1111-1111-111111111111';
const SEDE_V4 = '5b6f1c0e-3a52-4c1c-9a7e-2f0a8d4e9b10';

const JPEG = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.from(' JFIF ', 'binary'),
  Buffer.alloc(32, 1),
]);
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]),
  Buffer.alloc(32, 2),
]);

type Fila = {
  id: string;
  name: string;
  address: string;
  department: string;
  locality: string;
  capacity: number | null;
  latitude: number | null;
  isActive: boolean;
  imageKey: string | null;
};

type SedePublica = {
  id: string;
  name: string;
  locality: string;
  imageUrl: string | null;
};

describe('Flujo de sedes (e2e)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  let sedes: Map<string, Fila>;
  let eventosPorSede: Map<string, number>;
  let borradas: string[];

  const sede = (id: string, name: string): Fila => ({
    id,
    name,
    address: 'Av. Siempre Viva 123',
    department: 'Formosa',
    locality: 'Formosa',
    capacity: 100,
    latitude: -26.18,
    isActive: true,
    imageKey: null,
  });

  const conConteo = (f: Fila) => ({ ...f, _count: { matches: 0 } });

  beforeEach(async () => {
    sedes = new Map([
      [SEDE_SEED, sede(SEDE_SEED, 'Estadio Cincuentenario')],
      [SEDE_V4, sede(SEDE_V4, 'Polideportivo')],
    ]);
    eventosPorSede = new Map();
    borradas = [];
    let contador = 0;
    const objetos = new Map<string, Buffer>();

    const minio = {
      uploadFile: jest.fn(
        (file: Express.Multer.File, folder: string, filename: string) => {
          contador += 1;
          const clave = `${folder}/0000000${contador}-uuid-${filename}`;
          objetos.set(clave, file.buffer);
          return Promise.resolve(clave);
        },
      ),
      deleteFile: jest.fn((clave: string) => {
        borradas.push(clave);
        objetos.delete(clave);
        return Promise.resolve();
      }),
      getObjectStream: jest.fn(() => Promise.resolve(null)),
    };

    const prisma = {
      venue: {
        findUnique: jest.fn(
          (args: {
            where: { id: string };
            select?: Record<string, boolean>;
          }) => {
            const f = sedes.get(args.where.id);
            if (!f) return Promise.resolve(null);
            if (args.select) {
              return Promise.resolve(
                Object.fromEntries(
                  Object.keys(args.select).map((k) => [k, f[k as keyof Fila]]),
                ),
              );
            }
            return Promise.resolve(conConteo(f));
          },
        ),
        findMany: jest.fn((args: { where?: { isActive?: boolean } }) =>
          Promise.resolve(
            [...sedes.values()]
              .filter(
                (f) =>
                  args.where?.isActive === undefined ||
                  f.isActive === args.where.isActive,
              )
              .map((f) => ({ ...f })),
          ),
        ),
        count: jest.fn(() => Promise.resolve(sedes.size)),
        update: jest.fn(
          ({ where, data }: { where: { id: string }; data: Partial<Fila> }) => {
            Object.assign(sedes.get(where.id)!, data);
            return Promise.resolve({ ...sedes.get(where.id) });
          },
        ),
        updateMany: jest.fn(
          ({
            where,
            data,
          }: {
            where: { id: string; imageKey: string | null };
            data: Partial<Fila>;
          }) => {
            const f = sedes.get(where.id);
            if (!f || f.imageKey !== where.imageKey) {
              return Promise.resolve({ count: 0 });
            }
            Object.assign(f, data);
            return Promise.resolve({ count: 1 });
          },
        ),
        delete: jest.fn(({ where }: { where: { id: string } }) => {
          const f = sedes.get(where.id);
          sedes.delete(where.id);
          return Promise.resolve(f);
        }),
      },
      calendarEvent: {
        count: jest.fn(({ where }: { where: { venueId: string } }) =>
          Promise.resolve(eventosPorSede.get(where.venueId) ?? 0),
        ),
      },
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: ACCESS_SECRET,
          signOptions: ACCESS_SIGN_OPTIONS,
        }),
      ],
      controllers: [VenuesController, VenueImagesController],
      providers: [
        VenuesService,
        ScopeService,
        VenueImagesService,
        ImageUploadInterceptor,
        ImageSignaturePipe,
        JwtStrategy,
        { provide: MinioService, useValue: minio },
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: { get: jest.fn((key: string) => CONFIG[key]) },
        },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
        { provide: APP_INTERCEPTOR, useClass: CacheControlInterceptor },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    jwt = moduleFixture.get(JwtService);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const ADMIN = () =>
    `Bearer ${jwt.sign({
      sub: '44444444-4444-4444-8444-444444444444',
      email: 'admin@juegosevita.gob.ar',
      role: Role.ADMIN_PROVINCIAL,
      department: null,
      zone: null,
      type: 'access',
    })}`;

  const editar = (id: string, body: object) =>
    request(app.getHttpServer())
      .patch(`/venues/${id}`)
      .set('Authorization', ADMIN())
      .send(body);

  /** Listado público: sin sesión y con el filtro que usa /sedes. */
  const listadoPublico = () =>
    request(app.getHttpServer()).get('/venues?isActive=true').expect(200);

  const sedesPublicas = (res: request.Response) =>
    (res.body as { data: SedePublica[] }).data;

  const publica = async (id: string) =>
    sedesPublicas(await listadoPublico()).find((v) => v.id === id);

  it.each([
    ['del seed (id no RFC)', SEDE_SEED],
    ['con UUID v4', SEDE_V4],
  ])(
    'desactivar y reactivar una sede %s: vuelve al listado público',
    async (_n, id) => {
      expect(await publica(id)).toBeDefined();

      await editar(id, { isActive: false }).expect(200);
      expect(await publica(id)).toBeUndefined();

      await editar(id, { isActive: true }).expect(200);
      expect(await publica(id)).toBeDefined();
    },
  );

  it('la edición completa del formulario (todos los campos) se acepta', async () => {
    await editar(SEDE_SEED, {
      name: 'Estadio',
      address: 'Otra calle 1',
      department: 'Formosa',
      locality: 'Clorinda',
      capacity: 200,
      latitude: -25.1,
      longitude: -57.7,
      isActive: true,
    }).expect(200);
  });

  it('el cambio de nombre y localidad se ve en el listado público', async () => {
    await editar(SEDE_V4, {
      name: 'Nuevo nombre',
      locality: 'Clorinda',
    }).expect(200);
    expect(await publica(SEDE_V4)).toMatchObject({
      name: 'Nuevo nombre',
      locality: 'Clorinda',
    });
  });

  it('se puede vaciar capacidad y latitud con null (edición)', async () => {
    await editar(SEDE_V4, { capacity: null, latitude: null }).expect(200);
    expect(sedes.get(SEDE_V4)).toMatchObject({
      capacity: null,
      latitude: null,
    });
  });

  it('subir una foto cambia la imageUrl del listado público y borra la anterior', async () => {
    expect((await publica(SEDE_SEED))?.imageUrl).toBeNull();

    const subir = (buffer: Buffer, tipo: string, nombre: string) =>
      request(app.getHttpServer())
        .post(`/venues/${SEDE_SEED}/image`)
        .set('Authorization', ADMIN())
        .attach('file', buffer, { filename: nombre, contentType: tipo })
        .expect(201);

    await subir(JPEG, 'image/jpeg', 'a.jpg');
    const urlA = (await publica(SEDE_SEED))?.imageUrl;
    expect(urlA).toMatch(
      new RegExp(`^/api/v1/venues/${SEDE_SEED}/image\\?v=[0-9a-f]{12}$`),
    );

    await subir(PNG, 'image/png', 'b.png');
    const urlB = (await publica(SEDE_SEED))?.imageUrl;
    expect(urlB).not.toBe(urlA);
    expect(borradas).toHaveLength(1);
  });

  it('el listado público no lleva max-age: el navegador no sirve una copia vieja', async () => {
    const res = await listadoPublico();
    const cacheControl = String(res.headers['cache-control'] ?? '');
    expect(cacheControl).not.toMatch(/max-age/);
    expect(cacheControl).not.toMatch(/public/);
  });

  it('borrar una sede con eventos del calendario la desactiva en vez de borrarla', async () => {
    eventosPorSede.set(SEDE_V4, 2);
    await request(app.getHttpServer())
      .delete(`/venues/${SEDE_V4}`)
      .set('Authorization', ADMIN())
      .expect(200);
    expect(sedes.get(SEDE_V4)?.isActive).toBe(false);
  });

  it('borrar una sede sin eventos ni partidos la elimina', async () => {
    await request(app.getHttpServer())
      .delete(`/venues/${SEDE_V4}`)
      .set('Authorization', ADMIN())
      .expect(200);
    expect(sedes.has(SEDE_V4)).toBe(false);
  });
});
