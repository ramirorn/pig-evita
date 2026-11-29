// ===========================================
// Sincroniza el SUPER_ADMIN de la seed con el .env (stack Docker local)
// ===========================================
//
// Problema que resuelve: la seed —la única que fija la contraseña del
// administrador— corre sólo con la base vacía. La base vive en un volumen que
// sobrevive a cualquier `docker compose up --build`, así que si el `.env` de la
// raíz cambia (se regeneró, se editó SEED_ADMIN_PASSWORD, es otra PC) la base
// conserva la contraseña vieja y nadie puede entrar al panel.
//
// Qué hace, y nada más:
//   1. Pone en el usuario SEED_ADMIN_EMAIL la contraseña SEED_ADMIN_PASSWORD
//      (lo crea como SUPER_ADMIN activo si no existe). No toca otros usuarios
//      ni ningún otro dato.
//   2. Borra el bloqueo por intentos fallidos de esa cuenta en Redis, para que
//      los intentos con la contraseña vieja no la dejen trabada 15 minutos.
//
// Lo corre el entrypoint del stack local en cada arranque (SEED_ADMIN_SYNC_ON_START)
// y `npm run admin:sync` desde backend/. No corre en producción.
//
// Con `--check` sólo compara (no escribe nada): sale con 0 si la base acepta
// SEED_ADMIN_PASSWORD y con 3 si no. Lo usa `npm run admin:credenciales` para
// comprobar sin pasar por /auth/login, que gastaría intentos del límite.
import { PrismaClient, UserRole } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import * as argon2 from 'argon2';
import Redis from 'ioredis';
import { createHash } from 'node:crypto';
import 'dotenv/config';

/** Misma clave que `BloqueoPorCuenta` (src/modules/auth/login-lockout.ts). */
const PREFIJO_BLOQUEO = 'auth:login-fallos:';

async function limpiarBloqueo(email: string): Promise<void> {
  const host = process.env.REDIS_HOST;
  if (!host) return;
  const redis = new Redis({
    host,
    port: Number(process.env.REDIS_PORT ?? 6379),
    password: process.env.REDIS_PASSWORD || undefined,
    lazyConnect: true,
    connectTimeout: 3000,
    maxRetriesPerRequest: 1,
  });
  try {
    await redis.connect();
    const clave =
      PREFIJO_BLOQUEO +
      createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
    await redis.del(clave);
  } catch {
    // Sin Redis el bloqueo vive sólo en la memoria del backend, que se vacía al
    // reiniciarlo: no hace falta hacer nada más.
  } finally {
    redis.disconnect();
  }
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'sync-admin no corre con NODE_ENV=production: es una herramienta del stack local.',
    );
  }
  const email = (
    process.env.SEED_ADMIN_EMAIL || 'admin@juegosevita.gob.ar'
  ).toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password) {
    throw new Error('SEED_ADMIN_PASSWORD no está definida en el entorno.');
  }

  const soloComprobar = process.argv.includes('--check');
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  try {
    const actual = await prisma.user.findUnique({
      where: { email },
      select: { passwordHash: true },
    });
    // Si ya coincide no se reescribe: el arranque no cambia nada innecesario.
    // Un hash ilegible (corrupto, de otro algoritmo) cuenta como "no coincide":
    // se reemplaza en vez de abortar.
    const coincide =
      actual !== null &&
      (await argon2.verify(actual.passwordHash, password).catch(() => false));
    if (soloComprobar) {
      console.log(
        coincide
          ? `[sync-admin] ${email}: la base acepta SEED_ADMIN_PASSWORD.`
          : `[sync-admin] ${email}: la base tiene otra contraseña (o el usuario no existe).`,
      );
      process.exitCode = coincide ? 0 : 3;
      return;
    }
    if (!coincide) {
      const passwordHash = await argon2.hash(password);
      await prisma.user.upsert({
        where: { email },
        update: { passwordHash, isActive: true, refreshToken: null },
        create: {
          email,
          passwordHash,
          firstName: 'Super',
          lastName: 'Administrador',
          role: UserRole.SUPER_ADMIN,
          isActive: true,
        },
      });
    }
    await limpiarBloqueo(email);
    console.log(
      coincide
        ? `[sync-admin] ${email}: la contraseña ya coincide con SEED_ADMIN_PASSWORD.`
        : `[sync-admin] ${email}: contraseña actualizada desde SEED_ADMIN_PASSWORD.`,
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((e: unknown) => {
  console.error(
    '[sync-admin] No se pudo sincronizar el administrador:',
    e instanceof Error ? e.message : e,
  );
  process.exit(1);
});
