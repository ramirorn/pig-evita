// ===========================================
// E2E — Calendario: fechas y filtros (auditoría funcional)
// ===========================================
//
// No había ningún e2e del calendario. Se cubren el CRUD público/privado, la
// validación de DTO y el armado del rango de fechas.
// F-15, F-18 y F-24 de documentacion/auditoria-funcional.md quedaron
// corregidos: sus pruebas afirman el comportamiento correcto.
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import request from 'supertest';
import { App } from 'supertest/types';

import { CalendarController } from '../src/modules/calendar/calendar.controller';
import { CalendarService } from '../src/modules/calendar/calendar.service';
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

describe('Calendario (e2e)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  let findMany: jest.Mock;
  let create: jest.Mock;
  let venueFindUnique: jest.Mock;
  let update: jest.Mock;
  const eventoGuardado = {
    id: 'e1',
    title: 'Guardado',
    startDate: new Date('2026-12-10T10:00:00Z'),
    endDate: new Date('2026-12-11T10:00:00Z'),
  };

  const auth = (role: Role) => ({
    Authorization: `Bearer ${jwt.sign({ sub: 'u', email: 'u@t.test', role, type: 'access' })}`,
  });

  beforeEach(async () => {
    findMany = jest.fn(() => Promise.resolve([]));
    venueFindUnique = jest.fn(() => Promise.resolve(null));
    update = jest.fn((args: { data: Record<string, unknown> }) =>
      Promise.resolve({ ...eventoGuardado, ...args.data }),
    );
    create = jest.fn((args: { data: Record<string, unknown> }) =>
      Promise.resolve({ id: 'e1', ...args.data }),
    );
    const prisma = {
      calendarEvent: {
        findMany,
        count: jest.fn(() => Promise.resolve(0)),
        create,
        findUnique: jest.fn(() => Promise.resolve(null)),
        findFirst: jest.fn(() => Promise.resolve(eventoGuardado)),
        update,
      },
      venue: { findUnique: venueFindUnique },
      discipline: { findUnique: jest.fn(() => Promise.resolve(null)) },
    };
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: ACCESS_SECRET,
          signOptions: ACCESS_SIGN_OPTIONS,
        }),
      ],
      controllers: [CalendarController],
      providers: [
        CalendarService,
        JwtStrategy,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: { get: jest.fn((k: string) => CONFIG[k]) },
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

  const alta = (body: object, rol: Role = Role.ADMIN_PROVINCIAL) =>
    request(app.getHttpServer()).post('/calendar').set(auth(rol)).send(body);

  it('el listado es público', async () => {
    await request(app.getHttpServer()).get('/calendar').expect(200);
  });

  it.each([Role.DELEGADO, Role.ARBITRO, Role.COORDINADOR])(
    '%s no puede crear eventos → 403',
    async (rol) => {
      await alta({ title: 'x', startDate: '2026-12-01T10:00:00Z' }, rol).expect(
        403,
      );
    },
  );

  it('sin token no se crea → 401', async () => {
    await request(app.getHttpServer())
      .post('/calendar')
      .send({ title: 'x', startDate: '2026-12-01T10:00:00Z' })
      .expect(401);
  });

  it.each([
    [{ title: '', startDate: '2026-12-01T10:00:00Z' }],
    [{ title: 'x' }],
    [{ title: 'x', startDate: 'mañana' }],
    [{ title: 'x', startDate: '2026-12-01T10:00:00Z', stage: 'MUNDIAL' }],
    [{ title: 'x', startDate: '2026-12-01T10:00:00Z', otro: 1 }],
  ])('payload inválido %j → 400', async (mal) => {
    await alta(mal).expect(400);
  });

  it('alta válida → 201', async () => {
    await alta({
      title: 'Apertura',
      startDate: '2026-12-01T10:00:00Z',
      stage: 'ZONAL',
    }).expect(201);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('el rango fromDate/toDate se traduce a gte/lte sobre startDate', async () => {
    await request(app.getHttpServer())
      .get(
        '/calendar?fromDate=2026-12-01T00:00:00Z&toDate=2026-12-31T23:59:59Z',
      )
      .expect(200);
    const where = (
      findMany.mock.calls[0] as [
        { where: { startDate: { gte: Date; lte: Date } } },
      ]
    )[0].where;
    expect(where.startDate.gte).toEqual(new Date('2026-12-01T00:00:00Z'));
    expect(where.startDate.lte).toEqual(new Date('2026-12-31T23:59:59Z'));
  });

  it('F-18: toDate=YYYY-MM-DD incluye todo ese día', async () => {
    await request(app.getHttpServer())
      .get('/calendar?fromDate=2026-12-01&toDate=2026-12-01')
      .expect(200);
    const where = (
      findMany.mock.calls[0] as [{ where: { startDate: { lte: Date } } }]
    )[0].where;
    expect(where.startDate.lte.getTime()).toBeGreaterThanOrEqual(
      new Date('2026-12-01T23:59:59Z').getTime(),
    );
  });

  it('F-24: venueId/disciplineId que no son UUID se rechazan con 400', async () => {
    await alta({
      title: 'x',
      startDate: '2026-12-01T10:00:00Z',
      venueId: 'no-uuid',
    }).expect(400);
  });

  it('F-15: un evento que termina antes de empezar se rechaza con 400', async () => {
    await alta({
      title: 'Invertido',
      startDate: '2026-12-10T10:00:00Z',
      endDate: '2026-12-01T10:00:00Z',
    }).expect(400);
  });
  it('F-18: una marca de tiempo completa en toDate se respeta tal cual', async () => {
    await request(app.getHttpServer())
      .get('/calendar?toDate=2026-12-01T10:00:00Z')
      .expect(200);
    const where = (
      findMany.mock.calls[0] as [{ where: { startDate: { lte: Date } } }]
    )[0].where;
    expect(where.startDate.lte).toEqual(new Date('2026-12-01T10:00:00Z'));
  });

  it('F-24: una sede inexistente no crea el evento (404)', async () => {
    await alta({
      title: 'x',
      startDate: '2026-12-01T10:00:00Z',
      venueId: '99999999-9999-4999-8999-999999999999',
    }).expect(404);
    expect(create).not.toHaveBeenCalled();
  });

  it('F-24: con una sede existente el alta sigue funcionando', async () => {
    venueFindUnique.mockResolvedValue({
      id: '99999999-9999-4999-8999-999999999999',
    });
    await alta({
      title: 'x',
      startDate: '2026-12-01T10:00:00Z',
      venueId: '99999999-9999-4999-8999-999999999999',
    }).expect(201);
  });

  it('F-15: editar sólo endDate a una fecha anterior al inicio guardado → 400', async () => {
    await request(app.getHttpServer())
      .patch('/calendar/11111111-1111-4111-8111-111111111111')
      .set(auth(Role.ADMIN_PROVINCIAL))
      .send({ endDate: '2026-12-01T10:00:00Z' })
      .expect(400);
  });

  // -------------------------------------------------
  // Sedes en el evento: editar fechas, asignar y quitar
  // -------------------------------------------------
  // Las sedes del seed tienen ids "de mano" (variante `1`): Postgres los acepta
  // pero `IsUUID('all')` los rechazaba, así que cualquier evento con esa sede
  // devolvía 400 al editarlo y la sede no se podía asignar a uno nuevo.
  const EVENTO_ID = '11111111-1111-4111-8111-111111111111';
  const SEDE_SEED = '11111111-1111-1111-1111-111111111111';
  const SEDE_V4 = '5b6f1c0e-3a52-4c1c-9a7e-2f0a8d4e9b10';

  const editar = (body: object) =>
    request(app.getHttpServer())
      .patch(`/calendar/${EVENTO_ID}`)
      .set(auth(Role.ADMIN_PROVINCIAL))
      .send(body);

  it.each([
    ['sede del seed (id no RFC)', SEDE_SEED],
    ['sede con UUID v4', SEDE_V4],
  ])('editar las fechas de un evento con %s → 200', async (_n, venueId) => {
    venueFindUnique.mockResolvedValue({ id: venueId });
    // Exactamente lo que arma el formulario: ISO completo y todos los campos.
    await editar({
      title: 'Guardado',
      description: null,
      startDate: '2026-12-12T12:00:00.000Z',
      endDate: '2026-12-13T14:30:00.000Z',
      stage: null,
      disciplineId: null,
      venueId,
      isPublished: true,
    }).expect(200);
    const data = (
      update.mock.calls[0] as [{ data: Record<string, unknown> }]
    )[0].data;
    expect(data.venueId).toBe(venueId);
    expect(data.startDate).toEqual(new Date('2026-12-12T12:00:00.000Z'));
  });

  it.each([
    ['sede del seed (id no RFC)', SEDE_SEED],
    ['sede con UUID v4', SEDE_V4],
  ])('asignar una %s a un evento nuevo → 201', async (_n, venueId) => {
    venueFindUnique.mockResolvedValue({ id: venueId });
    await alta({
      title: 'Con sede',
      startDate: '2026-12-01T10:00:00.000Z',
      endDate: null,
      stage: null,
      venueId,
      disciplineId: null,
      isPublished: true,
    }).expect(201);
    const data = (
      create.mock.calls[0] as [{ data: Record<string, unknown> }]
    )[0].data;
    expect(data.venueId).toBe(venueId);
  });

  it('quitar la sede (venueId null o vacío) la deja en null', async () => {
    await editar({ venueId: null }).expect(200);
    await editar({ venueId: '' }).expect(200);
    for (const call of update.mock.calls as [
      { data: Record<string, unknown> },
    ][]) {
      expect(call[0].data.venueId).toBeNull();
    }
    expect(venueFindUnique).not.toHaveBeenCalled();
  });

  it('un venueId que no tiene forma de UUID sigue dando 400', async () => {
    await editar({ venueId: 'no-uuid' }).expect(400);
    const res = await editar({ venueId: '1111-1111' }).expect(400);
    // El mensaje habla de la sede, no del campo interno `venueId`.
    const cuerpo = JSON.stringify(res.body);
    expect(cuerpo).toContain('La sede elegida no es válida');
    expect(cuerpo).not.toContain('venueId');
  });

  it('editar con una sede inexistente → 404 y no actualiza', async () => {
    await editar({ venueId: SEDE_SEED }).expect(404);
    expect(update).not.toHaveBeenCalled();
  });
});
