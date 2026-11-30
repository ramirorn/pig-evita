// ===========================================
// InscriptionSteps — los cuatro pasos del asistente de inscripción
// ===========================================
import { useState } from 'react';
import { History } from 'lucide-react';
import { StepPersonalData } from './StepPersonalData';
import { StepSportSelection } from './StepSportSelection';
import { StepReview } from './StepReview';
import { StepSuccess } from './StepSuccess';
import type { InscriptionWizard } from './useInscriptionWizard';

/**
 * Decide qué paso se ve y reparte el estado del asistente entre los cuatro
 * componentes de paso. No dibuja nada propio: el encabezado y la barra de
 * progreso los pone quien lo usa, porque la inscripción pública y la del panel
 * de delegados los ubican distinto.
 *
 * Recibe el `wizard` entero como un solo prop: quien lo crea también necesita
 * su `step` para decidir qué encabezado mostrar.
 */
export function InscriptionSteps({ wizard }: { wizard: InscriptionWizard }) {
  const { step, setStep } = wizard;
  const [confirmandoDescarte, setConfirmandoDescarte] = useState(false);
  const nombre = [wizard.formData.firstName, wizard.formData.lastName]
    .map((parte) => parte.trim())
    .filter(Boolean)
    .join(' ');

  return (
    <>
      {/* Borrador recuperado: mismo aviso que el del plantel (`StepRoster`). */}
      {wizard.borradorRestaurado && step < 4 && (
        <div className="p-4 rounded-xl bg-secondary-50 border border-secondary-200 flex items-start gap-3">
          <History className="w-5 h-5 text-secondary-700 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex-1 text-sm text-secondary-900">
            <p className="font-bold">Recuperamos la inscripción que habías empezado.</p>
            <p className="text-xs mt-1">
              Volvieron los datos {nombre ? `de ${nombre}` : 'que habías cargado'} tal como los
              dejaste. Seguí desde donde quedaste, o descartala si preferís arrancar de cero.
            </p>
            {wizard.dniVencidoAlRestaurar.length > 0 && (
              <p className="text-xs mt-1 font-medium">
                La foto del DNI que habías subido venció mientras tanto: vas a tener que subirla de
                nuevo antes de confirmar.
              </p>
            )}
            {/* Dos toques, como en el plantel: está al lado del aviso que lo recuperó. */}
            {confirmandoDescarte ? (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <span className="text-xs font-bold">¿Seguro? Se borra todo lo que cargaste.</span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmandoDescarte(false);
                    wizard.descartarBorrador();
                  }}
                  className="px-3 py-1.5 pointer-coarse:min-h-11 rounded-lg text-xs font-bold text-white bg-destructive-600 hover:bg-destructive-700 active:bg-destructive-800 transition-colors duration-120"
                >
                  Sí, descartar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmandoDescarte(false)}
                  className="text-xs font-bold text-secondary-800 underline underline-offset-2 pointer-coarse:min-h-11 hover:text-secondary-900 active:text-secondary-950 transition-colors duration-120"
                >
                  No, seguir cargando
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmandoDescarte(true)}
                className="mt-2 text-xs font-bold text-secondary-800 underline underline-offset-2 pointer-coarse:min-h-11 hover:text-secondary-900 active:text-secondary-950 transition-colors duration-120"
              >
                Descartar y empezar de cero
              </button>
            )}
          </div>
        </div>
      )}

      {/* STEP 1: PERSONAL DATA */}
      {step === 1 && (
        <StepPersonalData
          formData={wizard.formData}
          setFormData={wizard.setFormData}
          calculatedAge={wizard.calculatedAge}
          onNext={wizard.handleNextToSport}
          nextLabel={wizard.labels.nextFromPersonalData}
        />
      )}

      {/* STEP 2: SPORTS & CATEGORY */}
      {step === 2 && (
        <StepSportSelection
          formData={wizard.formData}
          setFormData={wizard.setFormData}
          disciplines={wizard.disciplines}
          availableCategories={wizard.availableCategories}
          selectedCategory={wizard.selectedCategory}
          categoryCompatibility={wizard.categoryCompatibility}
          calculatedAge={wizard.calculatedAge}
          loadingDisciplines={wizard.loadingDisciplines}
          loadingCategories={wizard.loadingCategories}
          onBack={() => setStep(1)}
          onNext={wizard.handleNextToReview}
        />
      )}

      {/* STEP 3: REVIEW & CONFIRM */}
      {step === 3 && (
        <StepReview
          formData={wizard.formData}
          calculatedAge={wizard.calculatedAge}
          selectedDiscipline={wizard.selectedDiscipline}
          selectedCategory={wizard.selectedCategory}
          termsAccepted={wizard.termsAccepted}
          setTermsAccepted={wizard.setTermsAccepted}
          dni={wizard.dni}
          onDniSideChange={wizard.handleDniSideChange}
          dniListo={wizard.dniListo}
          isSubmitting={wizard.isSubmitting}
          onBack={wizard.handleBackFromReview}
          onSubmit={wizard.handleSubmitInscription}
          backLabel={wizard.labels.backFromReview}
          errorEnvio={wizard.errorEnvio}
        />
      )}

      {/* STEP 4: SUCCESS CREDENTIAL */}
      {step === 4 && wizard.createdInscription && (
        <StepSuccess
          createdInscription={wizard.createdInscription}
          formData={wizard.formData}
          selectedDiscipline={wizard.selectedDiscipline}
          selectedCategory={wizard.selectedCategory}
          onCopyCode={wizard.handleCopyCode}
          onDownloadQr={wizard.handleDownloadQr}
          onPrint={wizard.handlePrint}
          onReset={wizard.handleResetForm}
        />
      )}
    </>
  );
}
