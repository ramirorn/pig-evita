// ===========================================
// GlobalExceptionFilter — qué queda en el log (VULN-27, VULN-43)
// ===========================================
import {
  ArgumentsHost,
  ForbiddenException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { GlobalExceptionFilter } from './global-exception.filter';

function host(url: string, user?: { sub: string }): ArgumentsHost {
  const response = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    setHeader: jest.fn(),
    getHeader: jest.fn(),
  };
  const request = { url, method: 'GET', headers: {}, user };
  return {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;
}

describe('GlobalExceptionFilter — log', () => {
  const filtro = new GlobalExceptionFilter();
  let warn: jest.SpyInstance;
  let error: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  const escrito = (spy: jest.SpyInstance) => JSON.stringify(spy.mock.calls);

  it('VULN-27: un 403 queda registrado como acceso denegado, sin datos de la query', () => {
    filtro.catch(
      new ForbiddenException(),
      host('/api/v1/participants?search=40123456', { sub: 'u-1' }),
    );
    expect(warn).toHaveBeenCalledTimes(1);
    expect(escrito(warn)).toContain('Acceso denegado');
    expect(escrito(warn)).toContain('403');
    expect(escrito(warn)).toContain('u-1');
    expect(escrito(warn)).not.toContain('40123456');
  });

  it('VULN-27: un 401 también queda registrado', () => {
    filtro.catch(new UnauthorizedException(), host('/api/v1/users'));
    expect(escrito(warn)).toContain('401');
  });

  it('comportamiento previo: un 404 no se registra como acceso denegado', () => {
    filtro.catch(new NotFoundException(), host('/api/v1/news/x'));
    expect(warn).not.toHaveBeenCalled();
  });

  it('VULN-43: un error no controlado se registra sin el mensaje (que trae los valores de la consulta)', () => {
    const prisma = new Error(
      'Invalid `prisma.participant.create()` invocation: Unique constraint failed on dni = "40123456"',
    );
    prisma.name = 'PrismaClientKnownRequestError';
    (prisma as Error & { code?: string }).code = 'P2999';
    filtro.catch(prisma, host('/api/v1/participants'));
    expect(error).toHaveBeenCalledTimes(1);
    expect(escrito(error)).toContain('PrismaClientKnownRequestError');
    expect(escrito(error)).toContain('P2999');
    expect(escrito(error)).not.toContain('40123456');
  });

  it('VULN-43: algo que no es un Error también se registra (antes se perdía)', () => {
    filtro.catch('se rompió algo', host('/api/v1/news'));
    expect(error).toHaveBeenCalledTimes(1);
  });

  describe('base de datos caída', () => {
    const respuesta = (h: ArgumentsHost) =>
      h.switchToHttp().getResponse<{ status: jest.Mock; json: jest.Mock }>();

    it.each([
      ['no se pudo conectar (P1001)', 'PrismaClientKnownRequestError', 'P1001'],
      [
        'se agotó el pool de conexiones (P2024)',
        'PrismaClientKnownRequestError',
        'P2024',
      ],
      [
        'falló la inicialización del cliente',
        'PrismaClientInitializationError',
        undefined,
      ],
    ])('%s ⇒ 503 con un mensaje que dice qué pasa', (_caso, nombre, codigo) => {
      const e = new Error("Can't reach database server at `localhost:5434`");
      e.name = nombre;
      if (codigo) (e as Error & { code?: string }).code = codigo;
      const h = host('/api/v1/news');
      filtro.catch(e, h);
      expect(respuesta(h).status).toHaveBeenCalledWith(503);
      const cuerpo = respuesta(h).json.mock.calls[0][0];
      expect(cuerpo.message).toBe(
        'La base de datos no está disponible en este momento',
      );
      expect(JSON.stringify(cuerpo)).not.toContain('localhost:5434');
    });

    it('comportamiento previo: otro error de Prisma sigue siendo 500', () => {
      const e = new Error('Unique constraint failed');
      e.name = 'PrismaClientKnownRequestError';
      (e as Error & { code?: string }).code = 'P2999';
      const h = host('/api/v1/news');
      filtro.catch(e, h);
      expect(respuesta(h).status).toHaveBeenCalledWith(500);
    });
  });
});

describe('GlobalExceptionFilter — auditoría de accesos denegados (VULN-27)', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  const conRecorder = () => {
    const record = jest.fn();
    return { record, filtro: new GlobalExceptionFilter({ record }) };
  };

  it('un 403 se manda a la auditoría con la ruta sin query', () => {
    const { record, filtro } = conRecorder();
    filtro.catch(
      new ForbiddenException(),
      host('/api/v1/participants?search=40123456', { sub: 'u-1' }),
    );
    expect(record).toHaveBeenCalledTimes(1);
    expect(record.mock.calls[0][0]).toMatchObject({
      status: 403,
      method: 'GET',
      userId: 'u-1',
    });
    expect(JSON.stringify(record.mock.calls)).not.toContain('40123456');
  });

  it('las rutas de /auth no se duplican: las audita AuthService', () => {
    const { record, filtro } = conRecorder();
    filtro.catch(new UnauthorizedException(), host('/api/v1/auth/refresh'));
    expect(record).not.toHaveBeenCalled();
  });

  it('un 404 no es un acceso denegado', () => {
    const { record, filtro } = conRecorder();
    filtro.catch(new NotFoundException(), host('/api/v1/news/x'));
    expect(record).not.toHaveBeenCalled();
  });
});

// ===========================================
// Mensajes de error en castellano, sin internos
// ===========================================
import {
  BadRequestException,
  ConflictException,
  HttpException,
  PayloadTooLargeException,
} from '@nestjs/common';

function respuesta(exception: unknown, url = '/api/v1/x') {
  const h = host(url);
  const res = h
    .switchToHttp()
    .getResponse<{ json: jest.Mock; status: jest.Mock }>();
  new GlobalExceptionFilter().catch(exception, h);
  return {
    status: res.status.mock.calls[0][0] as number,
    body: res.json.mock.calls[0][0] as {
      statusCode: number;
      message: string;
      errors?: { field: string; message: string }[];
    },
  };
}

function prismaError(code: string, meta?: unknown) {
  const e = new Error(
    'Invalid `prisma.user.create()` invocation in C:\\srv\\dist\\users.service.js:42\nUnique constraint failed on the fields: (`email`)',
  ) as Error & { code: string; meta?: unknown };
  e.name = 'PrismaClientKnownRequestError';
  e.code = code;
  e.meta = meta;
  return e;
}

describe('GlobalExceptionFilter — mensajes en castellano', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  const pasaSinInternos = (texto: string) => {
    expect(texto).not.toMatch(
      /prisma|P20\d\d|constraint|C:\|dist|\.js:\d+|invocation|users_/i,
    );
  };

  it('P2002 → 409 con el nombre del campo en castellano y sin internos', () => {
    const { status, body } = respuesta(
      prismaError('P2002', { target: ['email'] }),
    );
    expect(status).toBe(409);
    expect(body.message).toBe(
      'Ya existe un registro con ese correo electrónico.',
    );
    pasaSinInternos(JSON.stringify(body));
  });

  it('P2002 con el nombre de un índice no filtra la tabla', () => {
    const { body } = respuesta(
      prismaError('P2002', { target: 'participants_dni_key' }),
    );
    expect(body.message).toBe('Ya existe un registro con ese DNI.');
    pasaSinInternos(JSON.stringify(body));
  });

  it('P2002 sin meta usa un texto genérico', () => {
    const { status, body } = respuesta(prismaError('P2002'));
    expect(status).toBe(409);
    expect(body.message).toBe('Ya existe un registro con esos datos.');
  });

  it('P2003 → 409 y P2025 → 404', () => {
    expect(
      respuesta(prismaError('P2003', { field_name: 'users_roleId_fkey' })),
    ).toMatchObject({
      status: 409,
      body: {
        message: 'El elemento relacionado no existe o todavía está en uso.',
      },
    });
    const nf = respuesta(prismaError('P2025'));
    expect(nf.status).toBe(404);
    expect(nf.body.message).toBe('No se encontró el elemento.');
    pasaSinInternos(JSON.stringify(nf.body));
  });

  it('un código de Prisma sin traducción sigue siendo un 500 genérico', () => {
    const { status, body } = respuesta(prismaError('P2999'));
    expect(status).toBe(500);
    expect(body.message).toBe('Error interno del servidor');
    pasaSinInternos(JSON.stringify(body));
  });

  it('413 de Multer y de body-parser salen en castellano', () => {
    expect(
      respuesta(new PayloadTooLargeException('File too large')).body.message,
    ).toBe('El archivo supera el tamaño máximo permitido.');
    expect(
      respuesta(
        Object.assign(new Error('raw'), {
          status: 413,
          type: 'entity.too.large',
          expose: true,
        }),
      ).body.message,
    ).toMatch(/supera el tamaño máximo/);
  });

  it('429 y textos estándar de Nest en inglés se traducen', () => {
    expect(
      respuesta(new HttpException('ThrottlerException: Too Many Requests', 429))
        .body.message,
    ).toMatch(/demasiados intentos/);
    expect(respuesta(new UnauthorizedException()).body.message).toMatch(
      /sesión/,
    );
    expect(
      respuesta(new ForbiddenException('Forbidden resource')).body.message,
    ).toMatch(/permiso/);
    expect(
      respuesta(new NotFoundException('Cannot GET /api/v1/x')).body.message,
    ).toBe('No se encontró lo que buscás.');
  });

  it('un mensaje de negocio ya en castellano pasa intacto', () => {
    expect(
      respuesta(new ConflictException('El participante ya está inscripto')).body
        .message,
    ).toBe('El participante ya está inscripto');
  });

  it('un 4xx con texto técnico se reemplaza por el mensaje del status', () => {
    const { body } = respuesta(
      new BadRequestException(
        'Invalid `prisma.user.findMany()` invocation in C:\\srv\\x.ts:10',
      ),
    );
    expect(body.message).toBe(
      'La solicitud no es válida. Revisá los datos e intentá de nuevo.',
    );
  });

  it('validación del pipe: conserva errors por campo y resume el message', () => {
    const { status, body } = respuesta(
      new BadRequestException({
        statusCode: 400,
        message: 'Hay 2 datos para corregir.',
        errors: [
          { field: 'nombre', message: 'El campo «nombre» es obligatorio.' },
          {
            field: 'startDate',
            message: 'La fecha de inicio debe ser una fecha válida.',
          },
        ],
      }),
    );
    expect(status).toBe(400);
    expect(body.message).toBe('Hay 2 datos para corregir.');
    expect(body.errors).toHaveLength(2);
  });

  it('validación con textos en inglés (pipe por defecto) se traduce', () => {
    const { body } = respuesta(
      new BadRequestException([
        'startDate must be a valid ISO 8601 date string',
      ]),
    );
    expect(body.message).toBe('La fecha de inicio debe ser una fecha válida.');
    expect(body.errors).toEqual([
      {
        field: 'startDate',
        message: 'La fecha de inicio debe ser una fecha válida.',
      },
    ]);
  });
});
