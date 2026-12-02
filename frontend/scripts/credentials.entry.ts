// Entry point for scripts/check-credentials.mjs. Re-exports the real source only.
export { loginSchema } from '@/schemas/auth';
export { createUserSchema, updateUserSchema } from '@/schemas/users';
export { UserRole } from '@/types';
