// ===========================================
// UnsavedChangesDialog — "leave without sending?" modal
// ===========================================
//
// Mounted once in App.tsx. It shows the question `useUnsavedChangesGuard` asks
// when someone tries to leave a form with unsent changes (see
// lib/leaveConfirmation.ts). Staying is the safe answer: it has the focus, and
// Escape, a click outside or the close button all mean "stay".
//
// Closing the tab or reloading is not covered here: the browser shows its own
// notice for that and no site can replace it.
import { useRef, useState, useSyncExternalStore } from 'react';
import { ClipboardPen, LogOut } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  leerSalidaPendiente,
  suscribirSalidaPendiente,
  type SalidaPendiente,
} from '@/lib/leaveConfirmation';

const sinSalida = () => null;

export function UnsavedChangesDialog() {
  const salida = useSyncExternalStore(suscribirSalidaPendiente, leerSalidaPendiente, sinSalida);

  // The last question stays on screen while the modal fades out, so the text
  // does not vanish mid-animation.
  const [mostrada, setMostrada] = useState<SalidaPendiente | null>(salida);
  if (salida && salida !== mostrada) setMostrada(salida);

  const seguirRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      open={salida !== null}
      onOpenChange={(abierto) => {
        if (!abierto) salida?.quedarse();
      }}
    >
      <DialogContent
        className="sm:max-w-[460px] p-0 overflow-hidden border-primary-100"
        showCloseButton={false}
        onOpenAutoFocus={(evento) => {
          evento.preventDefault();
          seguirRef.current?.focus();
        }}
      >
        <div className="h-1.5 bg-gradient-to-r from-primary-700 via-primary-500 to-accent-500" aria-hidden="true" />

        <div className="px-6 pt-5 pb-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-accent-50 border border-accent-200 flex items-center justify-center text-accent-700 shadow-sm">
              <ClipboardPen className="w-7 h-7" aria-hidden="true" />
            </div>

            <DialogHeader className="space-y-1.5 text-center sm:text-center">
              <DialogTitle className="text-lg font-bold text-primary-900">
                ¿Salir sin terminar?
              </DialogTitle>
              <DialogDescription className="text-sm leading-relaxed text-primary-700">
                {mostrada?.mensaje}
              </DialogDescription>
            </DialogHeader>
          </div>

          <DialogFooter className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
            <Button
              type="button"
              variant="outline"
              onClick={() => salida?.salir()}
              className="w-full sm:w-auto gap-2"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Salir de todos modos
            </Button>
            <Button
              ref={seguirRef}
              type="button"
              onClick={() => salida?.quedarse()}
              className="w-full sm:w-auto bg-primary-700 hover:bg-primary-800 active:bg-primary-900"
            >
              Seguir completando
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
