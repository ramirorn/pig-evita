// Entry point for scripts/check-session.mjs. Re-exports the real source only.
export {
  recordSessionEnd,
  peekSessionEnd,
  peekSessionReturnPath,
  clearSessionEnd,
  SESSION_END_MESSAGES,
} from '@/store/sessionEndReason';
export { destinoPostLogin } from '@/lib/adminRoutes';
export { UserRole } from '@/types';
