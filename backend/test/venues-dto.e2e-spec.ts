// ===========================================
// E2E — Contrato de alta/edición de sedes (F-16, F-37)
// ===========================================
//
// Controlador mínimo con los DTOs REALES de sedes y la misma configuración del
// ValidationPipe global: se valida el contrato del body sin Postgres ni MinIO.
import { Test, TestingModule } from '@nestjs/testing';
import {
  Body,
  Controller,
  INestApplication,
  Patch,
  Post,
  ValidationPipe,
} from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  CreateVenueDto,
  UpdateVenueDto,
} from '../src/modules/venues/dto/venues.dto';

@Controller('venues')
class VenuesStubController {
  @Post()
  create(@Body() dto: CreateVenueDto) {
    return dto;
  }

  @Patch()
  update(@Body() dto: UpdateVenueDto) {
    return dto;
  }
}

const BASE = {
  name: 'Polideportivo',
  address: 'Calle 1',
  locality: 'Formosa',
  department: 'Formosa',
};

describe('Sedes — validación del body (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [VenuesStubController],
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
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  const alta = (body: object) =>
    request(app.getHttpServer()).post('/venues').send(body);

  it('F-37: el alta acepta `isActive` (lo manda el formulario del panel)', async () => {
    const res = await alta({ ...BASE, isActive: true }).expect(201);
    expect(res.body.isActive).toBe(true);
  });

  it('el alta sin `isActive` sigue funcionando', async () => {
    await alta(BASE).expect(201);
  });

  it('una propiedad desconocida se sigue rechazando', async () => {
    await alta({ ...BASE, isAdmin: true }).expect(400);
  });

  it.each([
    [{ latitude: 999 }],
    [{ latitude: -90.5 }],
    [{ longitude: 999 }],
    [{ longitude: -180.5 }],
  ])('F-16: coordenada fuera de rango %j → 400', async (mal) => {
    await alta({ ...BASE, ...mal }).expect(400);
  });

  it('coordenadas reales de Formosa se aceptan', async () => {
    await alta({ ...BASE, latitude: -26.18, longitude: -58.17 }).expect(201);
  });

  describe('mapsUrl — link de "Cómo llegar"', () => {
    const POLICIAL =
      'https://www.google.com/maps/place/Polideportivo+Club+Policial/@-26.169305,-58.2039082,63a/data=!4m6!3m5!1s0x945caf6ef615fe53:0xbf03c5ea30fdb7c5?entry=ttu';

    it.each([
      ['un link corto de la app', 'https://maps.app.goo.gl/Lu6wZoyQKkw7LkGU9'],
      ['un link largo de Google Maps', POLICIAL],
      ['maps.google.com', 'https://maps.google.com/?q=-26.17,-58.18'],
      ['goo.gl/maps', 'https://goo.gl/maps/abc123'],
      ['google.com.ar/maps', 'https://www.google.com.ar/maps/place/Formosa'],
    ])('acepta %s', async (_caso, url) => {
      const res = await alta({ ...BASE, mapsUrl: url }).expect(201);
      expect(res.body.mapsUrl).toBe(url);
    });

    it('recorta los espacios de los bordes', async () => {
      const res = await alta({
        ...BASE,
        mapsUrl: '  https://maps.app.goo.gl/Lu6wZoyQKkw7LkGU9 ',
      }).expect(201);
      expect(res.body.mapsUrl).toBe(
        'https://maps.app.goo.gl/Lu6wZoyQKkw7LkGU9',
      );
    });

    it.each([
      ['http sin TLS', 'http://maps.app.goo.gl/Lu6wZoyQKkw7LkGU9'],
      ['otro sitio', 'https://evil.example.com/maps/place/x'],
      ['un dominio que imita a Google', 'https://google.com.evil.example/maps'],
      ['google.com fuera de /maps', 'https://www.google.com/search?q=formosa'],
      ['goo.gl fuera de /maps', 'https://goo.gl/abc123'],
      ['credenciales embebidas', 'https://user:pass@maps.app.goo.gl/abc'],
      ['un esquema peligroso', 'javascript:alert(1)'],
      ['texto que no es URL', 'cerca de la plaza'],
    ])('rechaza %s', async (_caso, url) => {
      const res = await alta({ ...BASE, mapsUrl: url }).expect(400);
      expect(JSON.stringify(res.body)).toContain('Google Maps');
    });

    it('el alta sin link sigue funcionando (comportamiento previo)', async () => {
      const res = await alta(BASE).expect(201);
      expect(res.body.mapsUrl).toBeUndefined();
    });

    it('en la edición, vacío o null quita el link', async () => {
      for (const valor of ['', '   ', null]) {
        const res = await request(app.getHttpServer())
          .patch('/venues')
          .send({ mapsUrl: valor })
          .expect(200);
        expect(res.body.mapsUrl).toBeNull();
      }
    });
  });

  it('F-16: la edición también valida el rango', async () => {
    await request(app.getHttpServer())
      .patch('/venues')
      .send({ latitude: 91 })
      .expect(400);
    await request(app.getHttpServer())
      .patch('/venues')
      .send({ isActive: false })
      .expect(200);
  });
});
