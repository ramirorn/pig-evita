// Entry point for scripts/check-leave-confirmation.mjs. Re-exports the real source only.
export {
  pedirConfirmacionDeSalida,
  leerSalidaPendiente,
  suscribirSalidaPendiente,
} from '@/lib/leaveConfirmation';
