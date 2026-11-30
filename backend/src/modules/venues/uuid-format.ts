// ===========================================
// UUID por formato (sedes y calendario)
// ===========================================
//
// `IsUUID('all')` y `ParseUUIDPipe` de las versiones actuales de
// class-validator / validator exigen además que el dígito de versión sea 1-8 y
// el de variante 8/9/a/b. Las sedes del seed usan ids "de mano"
// (`11111111-1111-1111-1111-111111111111`: variante `1`) que Postgres acepta sin
// problema en una columna `@db.Uuid` pero esas validaciones rechazan: editar un
// evento con esa sede, asignársela a uno nuevo o tocar la sede misma
// respondían 400. Acá se valida sólo la forma 8-4-4-4-12 hexadecimal, que es
// lo que la columna realmente exige; la existencia se verifica en el service.
import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

export const UUID_FORMAT =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Equivalente de `ParseUUIDPipe` que acepta cualquier UUID bien formado. */
@Injectable()
export class ParseUuidFormatPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (typeof value !== 'string' || !UUID_FORMAT.test(value)) {
      throw new BadRequestException('Validation failed (uuid is expected)');
    }
    return value;
  }
}
