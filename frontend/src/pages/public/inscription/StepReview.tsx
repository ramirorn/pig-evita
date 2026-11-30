// ===========================================
// Step 3: Review and Confirm Sub-component
// ===========================================
import { Checkbox } from '@/components/ui/checkbox';
import {
  AlertCircle,
  FileCheck2,
  User,
  Trophy,
  CheckCircle2,
  ArrowLeft,
  IdCard,
} from 'lucide-react';
import { DniUploadSection } from '@/components/documents/DniUploadSection';
import type { StagedDni, StagedFileRef, StagedSide } from '@/lib/documents/dniStaging';
import type { Discipline, Category } from '@/types';
import type { InscriptionFormData } from './StepPersonalData';
import { formatCategoryRange } from '@/lib/categoryRange';
import { DISCIPLINE_TYPE_LABELS, RESULT_TYPE_LABELS, SEX_LABELS } from '@/lib/constants';
import { etiquetaEnum } from '@/lib/format';

interface StepReviewProps {
  formData: InscriptionFormData;
  calculatedAge: number | null;
  selectedDiscipline?: Discipline;
  selectedCategory?: Category;
  termsAccepted: boolean;
  setTermsAccepted: (v: boolean) => void;
  /** DNI (frente y dorso) subido antes de enviar: obligatorio. */
  dni: StagedDni;
  onDniSideChange: (side: StagedSide, file: StagedFileRef | null) => void;
  dniListo: boolean;
  isSubmitting: boolean;
  onBack: () => void;
  onSubmit: () => void;
  /** A dónde vuelve el botón de atrás: al paso 2 o, sin él, al paso 1. */
  backLabel?: string;
  /** Por qué falló el último envío; queda fijo hasta corregir o reintentar. */
  errorEnvio?: string | null;
}

export function StepReview({
  formData,
  calculatedAge,
  selectedDiscipline,
  selectedCategory,
  termsAccepted,
  setTermsAccepted,
  dni,
  onDniSideChange,
  dniListo,
  isSubmitting,
  onBack,
  onSubmit,
  backLabel = 'Volver a Disciplina',
  errorEnvio = null,
}: StepReviewProps) {
  return (
    <div className="card p-6 md:p-8 space-y-6 shadow-md">
      <div className="flex items-center gap-2.5 pb-4 border-b border-primary-100 text-primary-800 font-bold text-lg">
        <FileCheck2 className="w-5 h-5 text-accent-600" />
        <span>Paso 3: Documentación y Confirmación Oficial</span>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Athlete Card */}
        <div className="p-5 rounded-2xl bg-surface border border-primary-100 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-primary-500 uppercase tracking-wider">
            <User className="w-4 h-4 text-primary-700" />
            Ficha del Participante
          </div>
          <div className="text-lg font-bold text-primary-900">
            {formData.lastName}, {formData.firstName}
          </div>
          <div className="text-xs text-primary-700 space-y-1">
            <p><span className="font-semibold">DNI:</span> {formData.dni}</p>
            <p><span className="font-semibold">Sexo:</span> {etiquetaEnum(SEX_LABELS, formData.sex)}</p>
            <p><span className="font-semibold">Fecha de Nac.:</span> {formData.birthDate} ({calculatedAge} años)</p>
            <p><span className="font-semibold">Departamento:</span> {formData.department}</p>
            <p><span className="font-semibold">Localidad:</span> {formData.locality}</p>
            {formData.phone && <p><span className="font-semibold">Teléfono:</span> {formData.phone}</p>}
          </div>
        </div>

        {/* Discipline Card */}
        <div className="p-5 rounded-2xl bg-surface border border-primary-100 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-primary-500 uppercase tracking-wider">
            <Trophy className="w-4 h-4 text-primary-700" />
            Inscripción Deportiva
          </div>
          <div className="text-lg font-bold text-primary-900">
            {selectedDiscipline?.name}
          </div>
          <div className="text-xs text-primary-700 space-y-1">
            <p><span className="font-semibold">Categoría:</span> {selectedCategory?.name}</p>
            <p><span className="font-semibold">Rango:</span> {selectedCategory ? formatCategoryRange(selectedCategory) : '—'}</p>
            <p><span className="font-semibold">Modalidad:</span> {etiquetaEnum(DISCIPLINE_TYPE_LABELS, selectedDiscipline?.type)}</p>
            <p><span className="font-semibold">Sistema de Puntuación:</span> {etiquetaEnum(RESULT_TYPE_LABELS, selectedDiscipline?.resultType)}</p>
            <p className="inline-flex items-center gap-1 text-secondary-700 font-bold bg-secondary-50 px-2 py-0.5 rounded-md mt-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Requisitos Cumplidos
            </p>
          </div>
        </div>
      </div>

      {/* DNI: lo único obligatorio. Se sube ahora y se adjunta al confirmar. */}
      <section
        aria-labelledby="dni-obligatorio-titulo"
        className="p-5 rounded-2xl bg-white border border-primary-200 space-y-3"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-primary-50 flex items-center justify-center">
            <IdCard className="w-5 h-5 text-primary-600" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id="dni-obligatorio-titulo"
              className="text-base font-extrabold text-primary-900 leading-tight"
            >
              DNI del participante (obligatorio)
            </h2>
            <p className="text-xs text-primary-600 mt-0.5">
              Subí una foto o PDF del frente y del dorso. Es lo único que se pide para inscribir: la
              ficha médica es opcional y la podés cargar después de confirmar.
            </p>
          </div>
        </div>
        <DniUploadSection
          value={dni}
          onSideChange={onDniSideChange}
          contextLabel={`de ${formData.lastName}, ${formData.firstName}`}
          headingLevel={3}
        />
      </section>

      {/* Terms and conditions */}
      <div className="p-4 rounded-xl bg-primary-50/70 border border-primary-100 space-y-3">
        <Checkbox
          checked={termsAccepted}
          onCheckedChange={setTermsAccepted}
          labelClassName="text-xs leading-relaxed text-primary-800"
          label="Declaro bajo juramento que los datos ingresados son verídicos y corresponden al participante. Acepto el reglamento general y normativas de los Juegos Evita Formoseños 2026."
        />
      </div>

      {/*
        El error del envío va fijo, pegado al botón: un toast se va solo y el
        delegado tiene que acordarse de qué decía mientras corrige.
      */}
      {errorEnvio && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-destructive-50 border border-destructive/30 flex items-start gap-3 text-sm text-destructive-700"
        >
          <AlertCircle className="w-5 h-5 text-destructive-500 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-bold">No se pudo registrar la inscripción.</p>
            <p className="text-xs mt-1">{errorEnvio}</p>
            <p className="text-xs mt-1 font-medium">
              {/* Sin respuesta del servidor, el mensaje ya lo dice: no repetirlo. */}
              {/sigue acá/.test(errorEnvio)
                ? 'Cuando vuelvas a intentar, no hace falta cargar nada de nuevo.'
                : 'Lo que cargaste sigue acá. Corregí lo que haga falta y volvé a confirmar.'}
            </p>
          </div>
        </div>
      )}

      <div className="pt-4 flex items-center justify-between border-t border-primary-100">
        <button
          type="button"
          onClick={onBack}
          className="pointer-coarse:min-h-11 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-semibold text-primary-600 hover:text-primary-900 active:text-primary-950 transition-colors duration-120"
        >
          <ArrowLeft className="w-4 h-4" />
          {backLabel}
        </button>

        <button
          type="button"
          onClick={onSubmit}
          disabled={!termsAccepted || !dniListo || isSubmitting}
          className="pointer-coarse:min-h-11 inline-flex items-center gap-2 px-8 py-3.5 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-secondary-500 to-secondary-600 hover:from-secondary-600 hover:to-secondary-700 active:from-secondary-700 active:to-secondary-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg transition-[background-color,box-shadow,transform] duration-120 active:scale-[0.98]"
        >
          {isSubmitting ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              Registrando Inscripción...
            </>
          ) : (
            <>
              <CheckCircle2 className="w-5 h-5 text-white" />
              Confirmar e Inscribirse
            </>
          )}
        </button>
      </div>
    </div>
  );
}
