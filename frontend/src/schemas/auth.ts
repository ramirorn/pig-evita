// ===========================================
// Schemas de autenticación
// ===========================================
import { z } from 'zod';
import { MAX_PASSWORD, emailObligatorio } from './_helpers';

// ==========================================
// Auth Schemas
// ==========================================

export const loginSchema = z.object({
  email: emailObligatorio(),
  // 8, no 6: `LoginDto` del backend exige `@MinLength(8)`. Con 6 el formulario
  // dejaba enviar una contraseña que el backend rechazaba con un 400.
  // Trimmed like the email: a space typed or pasted around the password is
  // not part of it (new passwords are trimmed too, see users.ts).
  password: z
    .string()
    .trim()
    .min(8, 'La contraseña debe tener al menos 8 caracteres')
    .max(MAX_PASSWORD, `La contraseña no puede superar los ${MAX_PASSWORD} caracteres`),
});
