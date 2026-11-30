// ===========================================
// E2E — Rotación atómica del refresh token (R04) y gracia ante repeticiones
// benignas del mismo token (bug "me desloguea al recargar varias veces")
//
// Con la gracia (`refresh-grace.ts`), repetir el MISMO token dentro de 30 s y
// con el mismo User-Agent devuelve el sucesor ya emitido; lo que sigue
// detectando reuso es un token viejo desde otro cliente (User-Agent distinto),
// tras otra rotación o tras un logout. Los tests de reuso usan `OTRO_CLIENTE`.
//
// La secuencia vieja era `findUnique` → `argon2.verify` → `update`: tres pasos
// sin atomicidad. Y la ventana entre el primero y el último no es despreciable,
// porque `argon2.verify` tarda decenas de milisegundos **a propósito**. Con N
// refresh concurrentes portando el mismo token, los N leían el mismo hash, los
// N verificaban contra él y los N escribían: N respuestas 200 y ninguna fila
// `REFRESH_TOKEN_REUSE`. O sea que la detección construida en T03 no se
// disparaba justo en el escenario para el que existe.
//
// Nota sobre el mock: **modela el estado**, no devuelve una constante.
// `updateMany` evalúa su `where` contra el `refreshToken` vigente y responde
// `count: 0` si no matchea, que es lo que hace Postgres con
// `UPDATE … WHERE id = $1 AND refresh_token = $2`. Un mock que respondiera
// `count: 1` siempre haría pasar por igual al código nuevo y al viejo, y el
// test no probaría nada. Verificado: con la implementación anterior estos casos
// fallan.
//
// Desviación del DoD, deliberada: el enunciado decía "los otros N−1 responden
// 401". Responden **403**, que es lo que ya devolvía este módulo para un
// refresh denegado (`ForbiddenException`, tanto en token vencido como en
// mismatch). Cambiarlo a 401 sólo para cumplir la letra del DoD habría alterado
// un contrato que el frontend ya consume, sin ganar nada: lo que importa del
// criterio es que **no sean 200**.
// ===========================================
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import request from 'supertest';
import { App } from 'supertest/types';
import cookieParser from 'cookie-parser';
import * as argon2 from 'argon2';
import { AuthController } from '../src/modules/auth/auth.controller';
import { AuthService } from '../src/modules/auth/auth.service';
import { AuthTokensService } from '../src/modules/auth/auth-tokens.service';
import {
  JwtStrategy,
  JwtRefreshStrategy,
} from '../src/modules/auth/strategies';
import { REFRESH_TOKEN_COOKIE } from '../src/modules/auth/auth.cookies';
import { PrismaService } from '../src/database/prisma.service';
import { AuditService } from '../src/modules/audit/audit.service';
import { AuditAction } from '../src/common/constants';

const API_PREFIX = 'api/v1';
const PASSWORD = 'Un-Password-Valido-123';
/** Un cliente distinto del titular: la gracia no se le aplica. */
const OTRO_CLIENTE = 'cliente-ajeno/1.0';

const CONFIG: Record<string, unknown> = {
  'app.nodeEnv': 'test',
  'app.apiPrefix': API_PREFIX,
  'jwt.accessSecret': 'test-access-secret-de-mas-de-32-caracteres',
  'jwt.accessExpiration': '15m',
  'jwt.refreshSecret': 'test-refresh-secret-de-mas-de-32-caracteres',
  'jwt.refreshExpiration': '7d',
};

const USER = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'delegado@juegosevita.gob.ar',
  firstName: 'Ana',
  lastName: 'Gómez',
  role: 'DELEGADO',
  isActive: true,
  passwordHash: '',
  refreshToken: null as string | null,
};

function readRefreshCookie(res: request.Response): string | undefined {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return raw?.find((cookie) => cookie.startsWith(`${REFRESH_TOKEN_COOKIE}=`));
}

/** Sólo `nombre=valor`: el atributo `Expires` cambia con el segundo. */
const valorDe = (res: request.Response): string | undefined =>
  readRefreshCookie(res)?.split(';')[0];

describe('Rotación atómica del refresh token (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: {
    user: { findUnique: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
    auditLog: { create: jest.Mock };
  };

  const filas = (): Record<string, any>[] =>
    prisma.auditLog.create.mock.calls.map((c) => c[0].data);

  const filasDe = (accion: string) =>
    filas().filter((f) => f.action === accion);

  beforeAll(async () => {
    USER.passwordHash = await argon2.hash(PASSWORD);
  });

  beforeEach(async () => {
    USER.refreshToken = null;

    prisma = {
      user: {
        findUnique: jest.fn(() => Promise.resolve({ ...USER })),
        update: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          if (data.refreshToken !== undefined) {
            USER.refreshToken = data.refreshToken as string | null;
          }
          return Promise.resolve({ ...USER });
        }),
        updateMany: jest.fn(
          ({
            where,
            data,
          }: {
            where: { id: string; refreshToken?: unknown };
            data: Record<string, unknown>;
          }) => {
            const esperado = where.refreshToken;
            const coincide =
              where.id === USER.id &&
              (esperado === undefined ||
                // `{ not: null }` = "hay alguna sesión viva".
                (typeof esperado === 'object' && esperado !== null
                  ? USER.refreshToken !== null
                  : USER.refreshToken === esperado));

            if (!coincide) return Promise.resolve({ count: 0 });

            if (data.refreshToken !== undefined) {
              USER.refreshToken = data.refreshToken as string | null;
            }
            return Promise.resolve({ count: 1 });
          },
        ),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({}),
      ],
      controllers: [AuthController],
      providers: [
        AuthService,
        AuthTokensService,
        AuditService,
        JwtStrategy,
        JwtRefreshStrategy,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: { get: jest.fn((key: string) => CONFIG[key]) },
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix(API_PREFIX);
    app.use(cookieParser());
    await app.init();
  });

  afterEach(async () => {
    USER.refreshToken = null;
    await app.close();
  });

  const login = () =>
    request(app.getHttpServer())
      .post(`/${API_PREFIX}/auth/login`)
      .send({ email: USER.email, password: PASSWORD });

  const refresh = (cookie: string, userAgent?: string) => {
    const req = request(app.getHttpServer())
      .post(`/${API_PREFIX}/auth/refresh`)
      .set('Cookie', cookie);
    return userAgent ? req.set('User-Agent', userAgent) : req;
  };

  /** El interceptor/AuditService no se esperan: hay que dejar correr la cola. */
  const flush = () =>
    new Promise((resolve) => setImmediate(resolve as () => void));

  // -------------------------------------------------
  // Repeticiones benignas: la misma respuesta, sin revocar
  // -------------------------------------------------
  describe.each([2, 3, 5])(
    '%i refresh concurrentes con el mismo token (pestañas / StrictMode)',
    (n) => {
      it('todos responden 200 con el MISMO sucesor y la sesión sigue viva', async () => {
        const cookie = readRefreshCookie(await login().expect(200)) as string;
        prisma.auditLog.create.mockClear();

        const respuestas = await Promise.all(
          Array.from({ length: n }, () => refresh(cookie)),
        );
        await flush();

        for (const r of respuestas) expect(r.status).toBe(200);
        const cookies = new Set(respuestas.map((r) => valorDe(r)));
        expect(cookies.size).toBe(1);
        expect(filasDe(AuditAction.REFRESH_TOKEN_REUSE)).toHaveLength(0);
        expect(USER.refreshToken).not.toBeNull();
      });

      it('rota UNA sola vez en la base', async () => {
        const cookie = readRefreshCookie(await login().expect(200)) as string;
        prisma.user.updateMany.mockClear();

        await Promise.all(Array.from({ length: n }, () => refresh(cookie)));

        expect(prisma.user.updateMany).toHaveBeenCalledTimes(1);
      });

      it('el sucesor compartido sirve para el refresh siguiente', async () => {
        const cookie = readRefreshCookie(await login().expect(200)) as string;
        const rs = await Promise.all(
          Array.from({ length: n }, () => refresh(cookie)),
        );
        const sucesor = readRefreshCookie(rs[0]) as string;

        await refresh(sucesor).expect(200);
      });
    },
  );

  describe('Recarga rápida: el navegador no vio el Set-Cookie', () => {
    it('repetir el token ya consumido devuelve el mismo sucesor (200), no revoca', async () => {
      // Reproduce el bug reportado: el servidor rotó, el XHR se abortó con la
      // recarga y el navegador sigue con la cookie vieja.
      const viejo = readRefreshCookie(await login().expect(200)) as string;
      const primero = await refresh(viejo).expect(200);
      await flush();
      prisma.auditLog.create.mockClear();

      const repetido = await refresh(viejo).expect(200);
      await flush();

      expect(valorDe(repetido)).toBe(valorDe(primero));
      expect(repetido.body.accessToken).toEqual(expect.any(String));
      expect(filasDe(AuditAction.REFRESH_TOKEN_REUSE)).toHaveLength(0);
      expect(USER.refreshToken).not.toBeNull();
    });

    it('10 recargas seguidas con la cookie vieja no cierran la sesión', async () => {
      const viejo = readRefreshCookie(await login().expect(200)) as string;
      for (let i = 0; i < 10; i++) {
        await refresh(viejo).expect(200);
      }
      await flush();
      expect(filasDe(AuditAction.REFRESH_TOKEN_REUSE)).toHaveLength(0);
      expect(USER.refreshToken).not.toBeNull();
    });
  });

  // -------------------------------------------------
  // El reuso real se sigue detectando
  // -------------------------------------------------
  describe('Reuso genuino', () => {
    it('token viejo desde OTRO cliente: 403 y se revoca toda la sesión', async () => {
      const cookie = readRefreshCookie(await login().expect(200)) as string;
      await refresh(cookie).expect(200);
      await flush();
      prisma.auditLog.create.mockClear();

      await refresh(cookie, OTRO_CLIENTE).expect(403);
      await flush();

      expect(filasDe(AuditAction.REFRESH_TOKEN_REUSE)).toHaveLength(1);
      expect(USER.refreshToken).toBeNull();
    });

    it('token de dos rotaciones atrás: su sucesor ya rotó, 403 y revocación', async () => {
      const c0 = readRefreshCookie(await login().expect(200)) as string;
      const c1 = readRefreshCookie(await refresh(c0).expect(200)) as string;
      await refresh(c1).expect(200);
      await flush();

      await refresh(c0).expect(403);
      await flush();
      expect(USER.refreshToken).toBeNull();
    });

    it('después de un logout el token viejo no resucita la sesión', async () => {
      const cookie = readRefreshCookie(await login().expect(200)) as string;
      const rotado = await refresh(cookie).expect(200);
      const access = rotado.body.accessToken as string;

      await request(app.getHttpServer())
        .post(`/${API_PREFIX}/auth/logout`)
        .set('Authorization', `Bearer ${access}`)
        .expect(200);

      await refresh(cookie).expect(403);
      expect(USER.refreshToken).toBeNull();
    });
  });

  // -------------------------------------------------
  // Lo que NO debe romperse
  // -------------------------------------------------
  describe('El camino legítimo sigue funcionando', () => {
    it('refresh secuencial: cada uno con el token que devolvió el anterior', async () => {
      let cookie = readRefreshCookie(await login().expect(200)) as string;

      for (let i = 0; i < 3; i++) {
        const res = await refresh(cookie).expect(200);
        expect(res.body.accessToken).toEqual(expect.any(String));
        cookie = readRefreshCookie(res) as string;
        expect(cookie).toBeDefined();
      }

      await flush();
      expect(filasDe(AuditAction.REFRESH_TOKEN_REUSE)).toHaveLength(0);
    });

    it('el token viejo deja de servir para otro cliente después de rotar', async () => {
      const viejo = readRefreshCookie(await login().expect(200)) as string;

      await refresh(viejo).expect(200);
      // Reusar el anterior desde otro cliente es el caso clásico de robo.
      await refresh(viejo, OTRO_CLIENTE).expect(403);

      await flush();
      expect(
        filasDe(AuditAction.REFRESH_TOKEN_REUSE).length,
      ).toBeGreaterThanOrEqual(1);
      expect(USER.refreshToken).toBeNull();
    });

    it('un solo refresh no genera ninguna fila de reuso', async () => {
      const cookie = readRefreshCookie(await login().expect(200)) as string;
      prisma.auditLog.create.mockClear();

      await refresh(cookie).expect(200);
      await flush();

      expect(filasDe(AuditAction.REFRESH_TOKEN_REUSE)).toHaveLength(0);
    });
  });

  // -------------------------------------------------
  // La rotación es condicional, no un update a ciegas
  // -------------------------------------------------
  // -------------------------------------------------
  // Que el UPDATE sea atómico no alcanza si el valor nuevo es igual al viejo
  // -------------------------------------------------
  describe('La rotación produce un token distinto', () => {
    it('dos logins en el mismo segundo no devuelven el mismo refresh token', async () => {
      // Hallazgo al escribir este test: el payload del refresh era
      // `{ sub, email, role, type }` y lo único que lo diferenciaba entre dos
      // emisiones eran `iat`/`exp`, que tienen resolución de UN SEGUNDO. Dos
      // tokens emitidos para el mismo usuario dentro del mismo segundo salían
      // byte a byte idénticos, así que "rotar" dejaba vigente el token viejo y
      // el reuso no se detectaba. Se cerró agregando un `jti` por emisión.
      const [a, b] = await Promise.all([login().expect(200), login()]);

      const cookieA = readRefreshCookie(a) as string;
      const cookieB = readRefreshCookie(b) as string;

      expect(cookieA).toBeDefined();
      expect(cookieB).toBeDefined();
      expect(cookieA).not.toEqual(cookieB);
    });

    it('el token que devuelve el refresh es distinto del que se usó', async () => {
      const cookie = readRefreshCookie(await login().expect(200)) as string;

      const res = await refresh(cookie).expect(200);
      const rotado = readRefreshCookie(res) as string;

      expect(rotado).not.toEqual(cookie);
    });
  });

  describe('Forma de la escritura', () => {
    it('rota con updateMany condicionado al hash leído', async () => {
      const cookie = readRefreshCookie(await login().expect(200)) as string;
      const hashPrevio = USER.refreshToken;

      await refresh(cookie).expect(200);

      // Es esta condición —y no el `update` por id que había antes— la que
      // hace que el motor resuelva la carrera: sólo el primero encuentra fila.
      expect(prisma.user.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: USER.id, refreshToken: hashPrevio },
        }),
      );
    });
  });
});
