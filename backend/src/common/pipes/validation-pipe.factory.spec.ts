// ===========================================
// ValidationPipe global — mensajes en castellano
// ===========================================
import { BadRequestException } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { crearValidationPipe } from './validation-pipe.factory';
import { traducirMensajeValidacion } from './mensajes-validacion';

enum Rol {
  A = 'a',
  B = 'b',
}

class Hijo {
  @IsString()
  name!: string;
}

class Dto {
  @IsDateString()
  startDate!: string;

  @IsNotEmpty()
  @IsString()
  nombre!: string;

  @IsEmail()
  email!: string;

  @IsInt()
  @Min(1)
  @Max(10)
  limit!: number;

  @IsUUID()
  teamId!: string;

  @IsEnum(Rol)
  role!: Rol;

  @IsString()
  @MinLength(3)
  @MaxLength(5)
  @IsOptional()
  descripcion?: string;

  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => Hijo)
  categories!: Hijo[];
}

async function errorDe(valor: unknown) {
  const pipe = crearValidationPipe();
  try {
    await pipe.transform(valor, { type: 'body', metatype: Dto });
  } catch (e) {
    expect(e).toBeInstanceOf(BadRequestException);
    return (e as BadRequestException).getResponse() as {
      statusCode: number;
      message: string;
      errors: { field: string; message: string }[];
    };
  }
  throw new Error('se esperaba un error de validación');
}

describe('ValidationPipe en castellano', () => {
  it('devuelve errores por campo con el nombre del campo en castellano', async () => {
    const r = await errorDe({
      startDate: 'no-es-fecha',
      nombre: '',
      email: 'x',
      limit: 99,
      teamId: 'abc',
      role: 'z',
      descripcion: 'ab',
      categories: [{ name: null }],
      extra: 1,
    });
    const por = Object.fromEntries(r.errors.map((e) => [e.field, e.message]));
    expect(r.statusCode).toBe(400);
    expect(por.startDate).toBe('La fecha de inicio debe ser una fecha válida.');
    expect(por.nombre).toBe('El campo «nombre» es obligatorio.');
    expect(por.email).toBe(
      'El correo electrónico debe ser un correo electrónico válido.',
    );
    expect(por.limit).toBe(
      'El límite de resultados no puede ser mayor que 10.',
    );
    expect(por.teamId).toBe(
      'El equipo tiene un identificador que no es válido.',
    );
    expect(por.role).toBe(
      'El rol no es una opción válida. Elegí una de la lista.',
    );
    expect(por.descripcion).toBe(
      'La descripción debe tener al menos 3 caracteres.',
    );
    expect(por['categories.0.name']).toBe('El nombre debe ser un texto.');
    expect(por.extra).toBe('La propiedad «extra» no está permitida.');
  });

  it('no deja ningún mensaje en inglés', async () => {
    const r = await errorDe({ categories: [] });
    for (const e of r.errors) {
      expect(e.message).not.toMatch(/\b(must|should|be a|string|number)\b/i);
    }
    expect(r.message).toMatch(/^Hay \d+ datos para corregir\.$/);
  });

  it('con un único error el message es ese error', async () => {
    const r = await errorDe({
      startDate: '2026-01-01',
      nombre: 'x',
      email: 'a@b.co',
      limit: 5,
      teamId: '8d3f6a8e-1c3b-4c0e-9a3c-6f3f2b5c7a11',
      role: 'a',
      categories: [{ name: 'x' }],
      extra: 1,
    });
    expect(r.errors).toHaveLength(1);
    expect(r.message).toBe(r.errors[0].message);
  });

  it('respeta un mensaje ya escrito en castellano por el DTO', () => {
    expect(
      traducirMensajeValidacion('El DNI debe tener 7 u 8 dígitos', 'dni'),
    ).toBe('El DNI debe tener 7 u 8 dígitos');
  });

  it('un mensaje en inglés desconocido cae en un texto genérico en castellano', () => {
    const m = traducirMensajeValidacion(
      'foo is weird and invalid',
      'startDate',
    );
    expect(m).toBe('La fecha de inicio no es válido.');
    expect(m).not.toMatch(/weird/);
  });
});
