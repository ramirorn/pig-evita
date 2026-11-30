// ===========================================
// ValidationPipe global con mensajes en castellano
// ===========================================
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import type { ValidationError } from '@nestjs/common';
import {
  type ErrorDeCampo,
  resumenDeErrores,
  sinRepetidos,
  traducirMensajeValidacion,
} from './mensajes-validacion';

/** Aplana el árbol de `ValidationError` (DTO anidados) en errores por campo. */
export function aplanarErrores(
  errores: readonly ValidationError[],
  prefijo = '',
): ErrorDeCampo[] {
  const salida: ErrorDeCampo[] = [];
  for (const error of errores) {
    const camino = prefijo ? `${prefijo}.${error.property}` : error.property;
    for (const mensaje of Object.values(error.constraints ?? {})) {
      salida.push({
        field: camino,
        message: traducirMensajeValidacion(mensaje, camino),
      });
    }
    if (error.children?.length) {
      salida.push(...aplanarErrores(error.children, camino));
    }
  }
  return salida;
}

/**
 * Arma el 400 de validación: `message` resume, `errors` detalla campo por
 * campo. El filtro global respeta este cuerpo tal cual.
 */
export function crearErrorDeValidacion(
  errores: readonly ValidationError[],
): BadRequestException {
  const detalle = sinRepetidos(aplanarErrores(errores));
  const lista =
    detalle.length > 0
      ? detalle
      : [{ field: '', message: 'Los datos enviados no son válidos.' }];
  return new BadRequestException({
    statusCode: 400,
    message: resumenDeErrores(lista),
    errors: lista,
  });
}

/** El `ValidationPipe` de la aplicación (mismas opciones que usaba `main.ts`). */
export function crearValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
    exceptionFactory: crearErrorDeValidacion,
  });
}
