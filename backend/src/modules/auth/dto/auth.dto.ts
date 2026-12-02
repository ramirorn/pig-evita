// ===========================================
// Auth DTOs
// ===========================================
import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';
import { Trim } from '../../../common/transformers';

export class LoginDto {
  @ApiProperty({
    description: 'Email del usuario',
    example: 'admin@juegosevita.gob.ar',
  })
  // A space typed or pasted around the email or the password is not part of
  // it: trimmed before validating, so ' clave' logs in like 'clave'. New
  // passwords are trimmed the same way (users.dto.ts), so no stored password
  // starts or ends with a space.
  @Trim()
  @IsEmail({}, { message: 'Debe ser un email válido' })
  @IsNotEmpty({ message: 'El email es obligatorio' })
  email: string;

  @ApiProperty({ description: 'Contraseña', example: 'Admin123!@#' })
  @Trim()
  @IsString({ message: 'La contraseña debe ser un texto' })
  @IsNotEmpty({ message: 'La contraseña es obligatoria' })
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  password: string;
}

export class AuthResponseDto {
  @ApiProperty({ description: 'Token de acceso JWT' })
  accessToken: string;

  @ApiProperty({ description: 'Datos del usuario autenticado' })
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
  };
}

export class RefreshResponseDto {
  @ApiProperty({ description: 'Nuevo token de acceso JWT' })
  accessToken: string;
}
