// ===========================================
// DniUploadSection — el DNI (frente y dorso) antes de enviar la inscripción
// ===========================================
//
// El DNI es el único papel obligatorio y se sube ANTES de inscribir: acá el
// archivo va a una zona de paso (`POST /documents/staging`) y el alta lo
// reclama con un token. Reusa `DocumentUploader` (vista previa, progreso,
// reintento, mensajes de error), así que se ve y se comporta como cualquier
// otra carga de papeles.
//
// Presentacional respecto del estado: quien lo usa guarda el `StagedDni`
// (wizard individual, fila del plantel) y decide qué hacer con él.
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { DocumentUploader, type DocumentUploadRequest } from '@/components/shared/DocumentUploader';
import { useStageDocument } from '@/hooks/useDocuments';
import { useNow } from '@/hooks/useNow';
import { DOCUMENT_TYPE_HINTS, STAGED_DNI_UPLOADER_RULES } from '@/lib/documents/documentRules';
import {
  STAGED_SIDES,
  STAGED_SIDE_LABELS,
  STAGED_SIDE_TYPES,
  describeSidesNotReady,
  expiredSides,
  isDniReady,
  stagedSideState,
  toStagedFileRef,
  type StagedDni,
  type StagedFileRef,
  type StagedSide,
} from '@/lib/documents/dniStaging';

interface DniUploadSectionProps {
  value: StagedDni | undefined;
  /**
   * Una cara cambió (`null` la quita). Se avisa por cara y no con el DNI entero:
   * frente y dorso se pueden estar subiendo a la vez, y un `StagedDni` armado
   * con el valor de antes pisaría al que terminó primero.
   */
  onSideChange: (side: StagedSide, file: StagedFileRef | null) => void;
  /** "de Pérez, Juan": desambigua los uploaders cuando hay varios en pantalla. */
  contextLabel?: string;
  headingLevel?: 3 | 4;
}

export function DniUploadSection({
  value,
  onSideChange,
  contextLabel,
  headingLevel = 4,
}: DniUploadSectionProps) {
  const stage = useStageDocument();
  const now = useNow();

  const uploadSide =
    (side: StagedSide) =>
    async (file: File, request: DocumentUploadRequest): Promise<void> => {
      const response = await stage.mutateAsync({
        type: STAGED_SIDE_TYPES[side],
        file,
        ...request,
      });
      onSideChange(side, toStagedFileRef(response));
    };

  const expired = expiredSides(value, now);
  const ready = isDniReady(value, now);
  const pending = describeSidesNotReady(value, now);

  return (
    <div className="space-y-3">
      <p role="status" aria-live="polite" className="text-sm">
        {ready ? (
          <span className="inline-flex items-center gap-2 font-medium text-secondary-700">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            El DNI está cargado. Se adjunta cuando envíes la inscripción.
          </span>
        ) : (
          <span className="inline-flex items-start gap-2 font-medium text-warning-800">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            {pending} El DNI es obligatorio para poder inscribir.
          </span>
        )}
      </p>

      {expired.length > 0 && (
        <p
          role="alert"
          className="rounded-xl bg-warning-50 border border-warning-200 px-3 py-2 text-xs text-warning-800"
        >
          {expired.length === 2 || !expired[0]
            ? 'Los archivos del DNI'
            : `El archivo del ${STAGED_SIDE_LABELS[expired[0]]}`}{' '}
          se subieron hace más de 2 horas y vencieron. Subí de nuevo lo que falta: no se pierde nada
          más de lo cargado.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {STAGED_SIDES.map((side) => {
          const file = stagedSideState(value, side, now) === 'ok' ? value?.[side] : undefined;
          return (
            <DocumentUploader
              // `key`: al vencer o cambiar de archivo el uploader arranca limpio.
              key={`${side}-${file?.token ?? 'vacio'}`}
              title={STAGED_SIDE_LABELS[side]}
              hint={DOCUMENT_TYPE_HINTS[STAGED_SIDE_TYPES[side]]}
              contextLabel={contextLabel}
              headingLevel={headingLevel}
              rules={STAGED_DNI_UPLOADER_RULES}
              loaded={file ? { name: file.originalName, size: file.fileSize } : null}
              onUpload={uploadSide(side)}
            />
          );
        })}
      </div>
    </div>
  );
}
