// ===========================================
// Leaving a form with unsaved changes: the confirmation modal
//
// The guard (useUnsavedChangesGuard) no longer uses window.confirm: it asks
// through a small store that the app-wide modal reads. What this pins:
//   1. The modal shows the form's own message while a leave is pending.
//   2. "Salir" and "Quedarse" each run once, even on a double click, and
//      close the modal.
//   3. When the guard drops the request (blocker released, page gone), the
//      modal closes without leaving or staying on its own.
//   4. A newer request replaces an older one; the old one cannot close it.
//
// Bundles the real source with esbuild, like check-session.mjs.
// Run with: npm run check:leave-confirmation
// ===========================================
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');
const SRC = path.join(RAIZ, 'src');
const SALIDA = path.join(RAIZ, 'node_modules', '.cache', 'check-leave-confirmation.mjs');

const problemas = [];
const verificaciones = [];
function comprobar(descripcion, condicion, detalle) {
  verificaciones.push(descripcion);
  if (!condicion) problemas.push(`${descripcion}${detalle ? ` — ${detalle}` : ''}`);
}

execSync(
  [
    'npx esbuild',
    `"${path.join(RAIZ, 'scripts', 'leave-confirmation.entry.ts')}"`,
    `"--outfile=${SALIDA}"`,
    '--bundle --format=esm --platform=node --log-level=error',
    `"--alias:@=${SRC}"`,
    '"--define:import.meta.env={\\"DEV\\":false}"',
  ].join(' '),
  { cwd: RAIZ, stdio: ['ignore', 'ignore', 'inherit'] },
);
const m = await import(pathToFileURL(SALIDA).href);

let avisos = 0;
const desuscribir = m.suscribirSalidaPendiente(() => { avisos += 1; });

comprobar('sin pedido no hay modal', m.leerSalidaPendiente() === null);

// 1 and 2: leave
let salidas = 0;
let quedadas = 0;
const descartar1 = m.pedirConfirmacionDeSalida({
  mensaje: 'Todavía no enviaste la inscripción.',
  alSalir: () => { salidas += 1; },
  alQuedarse: () => { quedadas += 1; },
});
const pedido1 = m.leerSalidaPendiente();
comprobar('con un pedido el modal muestra el mensaje del formulario', pedido1?.mensaje === 'Todavía no enviaste la inscripción.');
comprobar('abrir el pedido avisa al modal', avisos >= 1);
pedido1.salir();
pedido1.salir();
pedido1.quedarse();
comprobar('"Salir" corre una sola vez aunque se haga doble clic', salidas === 1, `salidas=${salidas}`);
comprobar('después de salir, "Quedarse" ya no corre', quedadas === 0, `quedadas=${quedadas}`);
comprobar('al salir el modal se cierra', m.leerSalidaPendiente() === null);
descartar1();
comprobar('descartar un pedido ya resuelto no rompe nada', m.leerSalidaPendiente() === null && salidas === 1 && quedadas === 0);

// 2: stay
salidas = 0;
quedadas = 0;
m.pedirConfirmacionDeSalida({ mensaje: 'b', alSalir: () => { salidas += 1; }, alQuedarse: () => { quedadas += 1; } });
const pedido2 = m.leerSalidaPendiente();
pedido2.quedarse();
pedido2.quedarse();
comprobar('"Quedarse" corre una sola vez', quedadas === 1 && salidas === 0, `quedadas=${quedadas} salidas=${salidas}`);
comprobar('al quedarse el modal se cierra', m.leerSalidaPendiente() === null);

// 3: dropped by the guard
salidas = 0;
quedadas = 0;
const descartar3 = m.pedirConfirmacionDeSalida({ mensaje: 'c', alSalir: () => { salidas += 1; }, alQuedarse: () => { quedadas += 1; } });
const pedido3 = m.leerSalidaPendiente();
descartar3();
comprobar('si la guardia descarta el pedido, el modal se cierra', m.leerSalidaPendiente() === null);
pedido3.salir();
pedido3.quedarse();
comprobar('un pedido descartado ya no sale ni se queda', salidas === 0 && quedadas === 0, `salidas=${salidas} quedadas=${quedadas}`);

// 4: a newer request replaces the old one
const descartarViejo = m.pedirConfirmacionDeSalida({ mensaje: 'viejo', alSalir() {}, alQuedarse() {} });
m.pedirConfirmacionDeSalida({ mensaje: 'nuevo', alSalir() {}, alQuedarse() {} });
comprobar('un pedido nuevo reemplaza al anterior', m.leerSalidaPendiente()?.mensaje === 'nuevo');
descartarViejo();
comprobar('descartar el pedido viejo no cierra el nuevo', m.leerSalidaPendiente()?.mensaje === 'nuevo');
m.leerSalidaPendiente().quedarse();

desuscribir();
const antes = avisos;
m.pedirConfirmacionDeSalida({ mensaje: 'd', alSalir() {}, alQuedarse() {} })();
comprobar('después de desuscribirse no llegan avisos', avisos === antes);

if (problemas.length) {
  console.error(`✗ check:leave-confirmation — ${problemas.length} de ${verificaciones.length} verificaciones fallaron:`);
  for (const p of problemas) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`✓ check:leave-confirmation — ${verificaciones.length} verificaciones`);
