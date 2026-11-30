// ===========================================
// Red del borrador de la inscripción individual
//
// Lo que este chequeo fija es lo que, si se rompe, le cuesta al delegado
// volver a cargar a la persona desde cero (o, peor, deja los datos de un menor
// a la vista del siguiente usuario de una PC compartida):
//
//   1. **Ida y vuelta.** Lo cargado (datos, paso, reglamento aceptado y los
//      tokens del DNI subido) vuelve igual después de un F5.
//   2. **Dueño (VULN-18).** Otro usuario no lo lee; al entrar otro o al cerrar
//      sesión se borra del navegador.
//   3. **Vida corta.** Más de 12 horas, se descarta.
//   4. **Nada lo voltea.** JSON roto, otra forma o un `localStorage` que tira
//      en ventana privada: se descarta sin excepción.
//   5. **El DNI vencido se nota.** Un token que venció mientras el borrador
//      esperaba se informa como vencido al restaurar.
//
// Se bundlea el **fuente real** con esbuild, igual que `check-roster.mjs`.
//
// Corre con: npm run check:individual-draft
// ===========================================
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');
const SRC = path.join(RAIZ, 'src');
const SALIDA = path.join(RAIZ, 'node_modules', '.cache', 'check-individual-draft.mjs');

const problemas = [];
const verificaciones = [];

function comprobar(descripcion, condicion, detalle) {
  verificaciones.push(descripcion);
  if (!condicion) problemas.push(`${descripcion}${detalle ? ` — ${detalle}` : ''}`);
}

// -------------------------------------------------
// `localStorage` de mentira, instalado ANTES de importar el bundle
// -------------------------------------------------
function instalarStorage({ rompe = false } = {}) {
  const datos = new Map();
  globalThis.localStorage = {
    getItem(clave) {
      if (rompe) throw new DOMException('acceso denegado');
      return datos.has(clave) ? datos.get(clave) : null;
    },
    setItem(clave, valor) {
      if (rompe) throw new DOMException('cuota excedida');
      datos.set(clave, String(valor));
    },
    removeItem(clave) {
      if (rompe) throw new DOMException('acceso denegado');
      datos.delete(clave);
    },
  };
  return datos;
}

instalarStorage();

execSync(
  [
    'npx esbuild',
    `"${path.join(RAIZ, 'scripts', 'individual-draft.entry.ts')}"`,
    `"--outfile=${SALIDA}"`,
    '--bundle --format=esm --platform=node --log-level=error',
    `"--alias:@=${SRC}"`,
    // `logger.ts` mira `import.meta.env.DEV`, que en Node no existe.
    '"--define:import.meta.env={\\"DEV\\":false}"',
  ].join(' '),
  { cwd: RAIZ, stdio: ['ignore', 'ignore', 'inherit'] },
);

const {
  leerBorradorIndividual,
  guardarBorradorIndividual,
  borrarBorradorIndividual,
  fijarDuenioBorradorIndividual,
  cerrarSesionBorradorIndividual,
  restaurarBorradorIndividual,
  hayDatosCargados,
  guardarBorradorPlantel,
  leerBorradorPlantel,
  fijarDuenioBorradorPlantel,
  Sex,
} = await import(pathToFileURL(SALIDA).href);

const CLAVE = 'evita_inscripcion_individual_borrador_v1';
const CLAVE_PLANTEL = 'evita_plantel_borrador_v2';
const UUID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const FORM_VACIO = {
  dni: '',
  firstName: '',
  lastName: '',
  birthDate: '',
  sex: Sex.MASCULINO,
  phone: '',
  email: '',
  department: 'Formosa',
  locality: '',
  address: '',
  disciplineId: UUID(1),
  categoryId: UUID(2),
};

const FORM_CARGADO = {
  ...FORM_VACIO,
  dni: '40123456',
  firstName: 'Lucía',
  lastName: 'Gómez',
  birthDate: '2012-05-04',
  sex: Sex.FEMENINO,
  locality: 'Clorinda',
  department: 'Pilcomayo',
};

const AHORA = new Date('2026-09-15T12:00:00.000Z');
const archivo = (token, expiresAt) => ({
  token,
  originalName: 'dni.jpg',
  fileSize: 1200,
  expiresAt,
});
const VIGENTE = new Date(AHORA.getTime() + 100 * 60_000).toISOString();
const VENCIDO = new Date(AHORA.getTime() - 5 * 60_000).toISOString();

const DATOS = {
  formData: FORM_CARGADO,
  step: 3,
  termsAccepted: true,
  dni: { frente: archivo('F1', VIGENTE), dorso: archivo('D1', VIGENTE) },
};

// -------------------------------------------------
// 1. Ida y vuelta
// -------------------------------------------------
{
  const datos = instalarStorage();
  fijarDuenioBorradorIndividual('usuario-a');

  comprobar('sin nada guardado, no hay borrador', leerBorradorIndividual(AHORA) === null);
  comprobar('guardar con sesión devuelve true', guardarBorradorIndividual(DATOS, AHORA) === true);

  const vuelto = leerBorradorIndividual(AHORA);
  comprobar('la persona a medio cargar vuelve después de un F5', vuelto !== null);
  comprobar(
    'vuelven los datos personales tal cual',
    vuelto?.formData?.dni === '40123456' &&
      vuelto?.formData?.firstName === 'Lucía' &&
      vuelto?.formData?.sex === Sex.FEMENINO &&
      vuelto?.formData?.locality === 'Clorinda',
  );
  comprobar('vuelve el paso en el que estaba', vuelto?.step === 3);
  comprobar('vuelve el reglamento aceptado', vuelto?.termsAccepted === true);
  comprobar(
    'vuelven los tokens del DNI subido (no el archivo)',
    vuelto?.dni?.frente?.token === 'F1' && vuelto?.dni?.dorso?.token === 'D1',
  );

  const guardado = JSON.parse(datos.get(CLAVE) ?? '{}');
  comprobar(
    'el borrador no guarda nada más que el estado del asistente y su dueño',
    Object.keys(guardado).sort().join() ===
      ['dni', 'duenio', 'formData', 'guardadoEn', 'step', 'termsAccepted'].join(),
    Object.keys(guardado).sort().join(),
  );
  comprobar(
    'usa una clave propia: no pisa el borrador del plantel',
    datos.has(CLAVE) && !datos.has(CLAVE_PLANTEL),
  );

  // Al confirmarse la inscripción, se borra.
  borrarBorradorIndividual();
  comprobar('al confirmarse la inscripción el borrador se borra', leerBorradorIndividual(AHORA) === null);
  comprobar('y no queda nada en el navegador', !datos.has(CLAVE));
}

// -------------------------------------------------
// 2. Convivencia con el borrador del plantel
// -------------------------------------------------
{
  instalarStorage();
  fijarDuenioBorradorIndividual('usuario-a');
  fijarDuenioBorradorPlantel('usuario-a');
  const plantel = [
    {
      id: 'x1',
      ...FORM_CARGADO,
      isSubstitute: false,
      isCaptain: false,
    },
  ];
  guardarBorradorPlantel(
    { disciplineId: UUID(1), categoryId: UUID(2), teamName: 'E', locality: 'C', department: 'P' },
    plantel,
  );
  guardarBorradorIndividual(DATOS, AHORA);
  borrarBorradorIndividual();
  comprobar(
    'borrar el borrador individual no toca el del plantel',
    leerBorradorPlantel()?.members?.length === 1,
  );
}

// -------------------------------------------------
// 3. Dueño (VULN-18)
// -------------------------------------------------
{
  let datos = instalarStorage();
  fijarDuenioBorradorIndividual('usuario-a');
  guardarBorradorIndividual(DATOS, AHORA);
  fijarDuenioBorradorIndividual('usuario-b');
  comprobar('otro usuario no ve el borrador del anterior', leerBorradorIndividual(AHORA) === null);
  comprobar('al entrar otro usuario, el borrador del anterior se borra', !datos.has(CLAVE));

  datos = instalarStorage();
  fijarDuenioBorradorIndividual('usuario-a');
  guardarBorradorIndividual(DATOS, AHORA);
  // Sesión vencida y vuelve a entrar la misma persona.
  fijarDuenioBorradorIndividual('usuario-a');
  comprobar(
    'si vuelve a entrar el mismo usuario, recupera su borrador',
    leerBorradorIndividual(AHORA)?.formData?.dni === '40123456',
  );

  // Un borrador escrito a mano con otro dueño tampoco se lee.
  datos.set(CLAVE, JSON.stringify({ ...JSON.parse(datos.get(CLAVE)), duenio: 'intruso' }));
  comprobar('un borrador de otro dueño no se lee', leerBorradorIndividual(AHORA) === null);

  datos = instalarStorage();
  fijarDuenioBorradorIndividual('usuario-a');
  guardarBorradorIndividual(DATOS, AHORA);
  cerrarSesionBorradorIndividual();
  comprobar('al cerrar sesión el borrador se borra', !datos.has(CLAVE));
  comprobar('sin sesión no hay borrador que leer', leerBorradorIndividual(AHORA) === null);
  comprobar(
    'sin sesión no se guarda nada (y se avisa)',
    guardarBorradorIndividual(DATOS, AHORA) === false && datos.size === 0,
  );
}

// -------------------------------------------------
// 4. Vida corta: 12 horas
// -------------------------------------------------
{
  instalarStorage();
  fijarDuenioBorradorIndividual('usuario-a');
  guardarBorradorIndividual(DATOS, new Date('2026-09-15T01:00:00.000Z'));
  comprobar(
    'un borrador de hace 11 horas sí se restaura',
    leerBorradorIndividual(AHORA) !== null,
  );

  instalarStorage();
  guardarBorradorIndividual(DATOS, new Date('2026-09-14T23:00:00.000Z'));
  comprobar(
    'un borrador de hace más de 12 horas ya no se restaura',
    leerBorradorIndividual(AHORA) === null,
  );
}

// -------------------------------------------------
// 5. Basura en el storage: se descarta, no rompe
// -------------------------------------------------
{
  const datos = instalarStorage();
  fijarDuenioBorradorIndividual('usuario-a');
  datos.set(CLAVE, '{ esto no es JSON');
  let exploto = false;
  let leido = 'sin leer';
  try {
    leido = leerBorradorIndividual(AHORA);
  } catch {
    exploto = true;
  }
  comprobar('un borrador corrupto no rompe la lectura', !exploto && leido === null);

  datos.set(
    CLAVE,
    JSON.stringify({ duenio: 'usuario-a', formData: 'ayer', step: 9, guardadoEn: AHORA.toISOString() }),
  );
  comprobar('un borrador con otra forma se descarta', leerBorradorIndividual(AHORA) === null);

  datos.set(
    CLAVE,
    JSON.stringify({
      duenio: 'usuario-a',
      formData: FORM_CARGADO,
      step: 3,
      termsAccepted: true,
      dni: {},
      guardadoEn: 'no-es-fecha',
    }),
  );
  comprobar('una fecha de guardado ilegible cuenta como vencida', leerBorradorIndividual(AHORA) === null);
}

// -------------------------------------------------
// 6. Modo privado: `localStorage` que tira
// -------------------------------------------------
{
  instalarStorage({ rompe: true });
  let exploto = false;
  let guardo = true;
  let leido = 'sin leer';
  try {
    fijarDuenioBorradorIndividual('usuario-a');
    guardo = guardarBorradorIndividual(DATOS, AHORA);
    leido = leerBorradorIndividual(AHORA);
    borrarBorradorIndividual();
    cerrarSesionBorradorIndividual();
  } catch {
    exploto = true;
  }
  comprobar('con localStorage inaccesible nada tira una excepción', !exploto);
  comprobar('cuando no se puede guardar, se avisa (false)', guardo === false);
  comprobar('leer con localStorage roto devuelve null', leido === null);
}

// -------------------------------------------------
// 7. Restaurar: DNI vencido y otra disciplina
// -------------------------------------------------
{
  const borrador = {
    duenio: 'usuario-a',
    formData: FORM_CARGADO,
    step: 3,
    termsAccepted: true,
    dni: { frente: archivo('F1', VENCIDO), dorso: archivo('D1', VIGENTE) },
    guardadoEn: AHORA.toISOString(),
  };
  const ahoraMs = AHORA.getTime();

  const igual = restaurarBorradorIndividual(
    borrador,
    { disciplineId: UUID(1), categoryId: UUID(2) },
    ahoraMs,
  );
  comprobar(
    'al restaurar, el frente vencido se informa como vencido',
    igual.dniVencido.join() === 'frente',
    igual.dniVencido.join(),
  );
  comprobar(
    'el token vencido se conserva para que la pantalla lo muestre como "venció"',
    igual.dni.frente?.token === 'F1' && igual.dni.dorso?.token === 'D1',
  );
  comprobar(
    'con la misma disciplina y categoría vuelve al mismo paso y con el reglamento aceptado',
    igual.step === 3 && igual.termsAccepted === true,
  );

  const sinVencer = restaurarBorradorIndividual(
    { ...borrador, dni: { frente: archivo('F1', VIGENTE), dorso: archivo('D1', VIGENTE) } },
    { disciplineId: UUID(1), categoryId: UUID(2) },
    ahoraMs,
  );
  comprobar('sin tokens vencidos, no se informa nada vencido', sinVencer.dniVencido.length === 0);

  const otra = restaurarBorradorIndividual(
    borrador,
    { disciplineId: UUID(7), categoryId: UUID(8) },
    ahoraMs,
  );
  comprobar(
    'con otra disciplina vuelven los datos de la persona, con la disciplina nueva',
    otra.formData.dni === '40123456' &&
      otra.formData.disciplineId === UUID(7) &&
      otra.formData.categoryId === UUID(8),
  );
  comprobar(
    'con otra disciplina se vuelve al paso 1 (la categoría hay que revalidarla) y sin reglamento aceptado',
    otra.step === 1 && otra.termsAccepted === false,
  );
}

// -------------------------------------------------
// 8. ¿Hay algo cargado? (decide si se guarda y si se avisa al salir)
// -------------------------------------------------
{
  comprobar(
    'el formulario recién abierto no cuenta como cargado',
    hayDatosCargados({ formData: FORM_VACIO, termsAccepted: false, dni: {} }, FORM_VACIO) === false,
  );
  comprobar(
    'escribir un nombre ya cuenta como cargado',
    hayDatosCargados(
      { formData: { ...FORM_VACIO, firstName: 'L' }, termsAccepted: false, dni: {} },
      FORM_VACIO,
    ) === true,
  );
  comprobar(
    'subir una cara del DNI ya cuenta como cargado',
    hayDatosCargados(
      { formData: FORM_VACIO, termsAccepted: false, dni: { frente: archivo('F', VIGENTE) } },
      FORM_VACIO,
    ) === true,
  );
}

// -------------------------------------------------
// Resultado
// -------------------------------------------------
if (problemas.length > 0) {
  console.error(`\n❌ ${problemas.length} problema(s) en el borrador de la inscripción individual:\n`);
  for (const problema of problemas) console.error(`  · ${problema}`);
  console.error('');
  process.exit(1);
}

console.log(`Chequeos ejecutados: ${verificaciones.length}`);
console.log('✅ El borrador de la inscripción individual se guarda, vuelve, es de su dueño y vence.');
