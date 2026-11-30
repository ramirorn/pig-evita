// ===========================================
// useInscriptionWizard — estado del asistente de inscripción (pública y delegados)
// ===========================================
import { useCallback, useEffect, useMemo, useState } from 'react';
import type React from 'react';
import { toast } from 'sonner';
import { Sex, type Inscription } from '@/types';
import { useAllDisciplines } from '@/hooks/useDisciplines';
import { useAllCategories } from '@/hooks/useCategories';
import { useCreateInscription } from '@/hooks/useInscriptions';
import { useNow } from '@/hooks/useNow';
import {
  describeSidesNotReady,
  isDniReady,
  stagedTokens,
  withStagedSide,
  type StagedDni,
  type StagedFileRef,
  type StagedSide,
} from '@/lib/documents/dniStaging';
import { logError } from '@/lib/logger';
import { getFriendlyError } from '@/lib/utils';
import { participantSchema } from '@/schemas';
import { copiarAlPortapapeles, MENSAJE_COPIA_FALLIDA } from '@/lib/clipboard';
import type { InscriptionFormData } from './StepPersonalData';
import {
  anioDeNacimiento,
  esPorAnioDeNacimiento,
  evaluarRango,
  formatCategoryRange,
} from '@/lib/categoryRange';
import {
  borrarBorradorIndividual,
  guardarBorradorIndividual,
  hayDatosCargados,
  leerBorradorIndividual,
  restaurarBorradorIndividual,
} from './individualDraft';

/** 1: Personal, 2: Disciplina, 3: Confirmación, 4: Credencial. */
export type WizardStep = 1 | 2 | 3 | 4;

const EMPTY_FORM: InscriptionFormData = {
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
  disciplineId: '',
  categoryId: '',
};

/** Disciplina y categoría ya elegidas antes de abrir el asistente. */
export interface InscriptionPreselection {
  disciplineId: string;
  categoryId: string;
}

function formularioInicial(preselection?: InscriptionPreselection): InscriptionFormData {
  if (!preselection) return EMPTY_FORM;
  return { ...EMPTY_FORM, ...preselection };
}

interface InscriptionWizardOptions {
  /**
   * Cómo se nombra al inscripto en los mensajes de error de compatibilidad.
   * En la inscripción pública el que carga los datos es el propio participante
   * ("Tu edad"); en el panel de delegados es un tercero ("La edad del
   * participante").
   */
  ageSubject?: string;
  /** Prefijo con el que se identifica el origen en los logs de error. */
  logScope?: string;
  /**
   * Disciplina y categoría ya elegidas afuera del asistente.
   *
   * Cuando viene, el **paso 2 desaparece**: la selección deportiva ya está
   * hecha y el asistente va del paso 1 (datos de la persona) directo al 3
   * (confirmación). Es lo que usa el panel de administración, donde ahora se
   * elige primero el deporte —para poder decir cuántos titulares pide— y recién
   * después se cargan las personas.
   */
  preselection?: InscriptionPreselection;
}

/**
 * Toda la máquina de estados de la inscripción: los datos cargados, en qué paso
 * está, qué se deriva de esos datos (edad, categorías compatibles) y las
 * validaciones que habilitan cada avance.
 *
 * Vive fuera de la página porque no tiene nada de layout: la página sólo elige
 * qué paso mostrar. Devuelve un objeto único en lugar de una tupla para que los
 * subcomponentes de paso reciban exactamente lo que ya recibían por props.
 *
 * Lo usan las dos inscripciones —la pública y la del panel de delegados—, que
 * eran el mismo asistente duplicado línea por línea y sólo se diferencian en
 * cómo le hablan al que está cargando los datos.
 */
export function useInscriptionWizard({
  ageSubject = 'Tu edad',
  logScope = 'InscriptionPage',
  preselection,
}: InscriptionWizardOptions = {}) {
  const preDisciplineId = preselection?.disciplineId;
  const preCategoryId = preselection?.categoryId;
  /** El formulario recién abierto: contra esto se decide si hay algo cargado. */
  const inicial = useMemo(
    () =>
      formularioInicial(
        preDisciplineId !== undefined && preCategoryId !== undefined
          ? { disciplineId: preDisciplineId, categoryId: preCategoryId }
          : undefined,
      ),
    [preDisciplineId, preCategoryId],
  );

  // Borrador (`individualDraft.ts`): se lee una sola vez, al montar, y de ahí
  // sale el estado inicial. Leerlo en el inicializador —y no en un efecto— evita
  // un primer render vacío que el guardado automático tomaría por "no hay nada".
  const [restauracion] = useState(() => {
    const borrador = leerBorradorIndividual();
    return borrador ? restaurarBorradorIndividual(borrador, preselection, Date.now()) : null;
  });

  const [step, setStep] = useState<WizardStep>(restauracion?.step ?? 1);
  const [formData, setFormDataState] = useState<InscriptionFormData>(
    () => restauracion?.formData ?? formularioInicial(preselection),
  );
  const [termsAccepted, setTermsAcceptedState] = useState(restauracion?.termsAccepted ?? false);
  const [createdInscription, setCreatedInscription] = useState<Inscription | null>(null);
  // El DNI se sube ANTES de inscribir (staging): acá viven sus tokens.
  const [dni, setDni] = useState<StagedDni>(restauracion?.dni ?? {});
  const now = useNow();
  const dniListo = isDniReady(dni, now);

  /**
   * El error del último envío, fijo junto al botón de confirmar. Un toast se va
   * a los cinco segundos y obliga a acordarse de qué decía mientras se corrige.
   */
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [borradorRestaurado, setBorradorRestaurado] = useState(restauracion !== null);
  const [storageDisponible, setStorageDisponible] = useState(true);

  // Cualquier corrección deja de mostrar el error viejo: era sobre otros datos.
  const setFormData = useCallback<React.Dispatch<React.SetStateAction<InscriptionFormData>>>(
    (valor) => {
      setErrorEnvio(null);
      setFormDataState(valor);
    },
    [],
  );
  const setTermsAccepted = useCallback((valor: boolean) => {
    setErrorEnvio(null);
    setTermsAcceptedState(valor);
  }, []);

  const hayCambios = hayDatosCargados({ formData, termsAccepted, dni }, inicial);

  // Borrador: se guarda en cada cambio mientras no se haya inscripto. Un
  // formulario que volvió a quedar como recién abierto no deja borrador.
  useEffect(() => {
    if (step === 4) return;
    if (!hayCambios) {
      borrarBorradorIndividual();
      return;
    }
    const guardado = guardarBorradorIndividual({ formData, step, termsAccepted, dni });
    if (!guardado) setStorageDisponible(false);
  }, [step, formData, termsAccepted, dni, hayCambios]);

  // Las categorías se piden **de la disciplina elegida**, no todas. Antes era
  // `useCategories({ limit: 100 })` filtrando en el cliente, y 100 es el máximo
  // que acepta el backend: pasadas las 100 categorías del sistema, las últimas
  // disciplinas mostraban el selector vacío, sin error ni toast, porque la
  // query salía bien y `loadingCategories` quedaba en `false` (R09).
  const { data: disciplines, isLoading: loadingDisciplines } = useAllDisciplines();
  const { data: categories, isLoading: loadingCategories } = useAllCategories(
    { disciplineId: formData.disciplineId },
    { enabled: Boolean(formData.disciplineId) },
  );
  const createMutation = useCreateInscription();

  // Edad calculada a partir de la fecha de nacimiento.
  const calculatedAge = useMemo(() => {
    if (!formData.birthDate) return null;
    const birth = new Date(formData.birthDate);
    if (isNaN(birth.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age;
  }, [formData.birthDate]);

  // El backend ya devuelve sólo las de esta disciplina; acá queda el filtro de
  // activas, que no es un parámetro de la consulta.
  const availableCategories = useMemo(() => {
    if (!formData.disciplineId || !categories) return [];
    return categories.filter(
      (cat) => cat.disciplineId === formData.disciplineId && cat.isActive,
    );
  }, [formData.disciplineId, categories]);

  const selectedDiscipline = useMemo(() => {
    return disciplines?.find((d) => d.id === formData.disciplineId);
  }, [formData.disciplineId, disciplines]);

  const selectedCategory = useMemo(() => {
    return categories?.find((c) => c.id === formData.categoryId);
  }, [formData.categoryId, categories]);

  // Chequeo de edad y sexo contra la categoría elegida.
  const categoryCompatibility = useMemo(() => {
    if (!selectedCategory || calculatedAge === null) return { valid: true, message: '' };

    if (evaluarRango(selectedCategory, formData.birthDate).ok === false) {
      // `ageSubject` habla de edad ("Tu edad", "La edad del participante"):
      // en una categoría por año lo que no entra es el año de nacimiento.
      const sujeto = esPorAnioDeNacimiento(selectedCategory)
        ? `El año de nacimiento (${anioDeNacimiento(formData.birthDate)})`
        : `${ageSubject} (${calculatedAge} años)`;
      return {
        valid: false,
        message: `${sujeto} no está dentro del rango permitido (${formatCategoryRange(selectedCategory)}).`,
      };
    }

    if (selectedCategory.sex !== Sex.MIXTO && selectedCategory.sex !== formData.sex) {
      return {
        valid: false,
        message: `Esta categoría está designada para ${selectedCategory.sex === Sex.FEMENINO ? 'Femenino' : 'Masculino'}.`,
      };
    }

    return {
      valid: true,
      message: '¡Cumple todos los requisitos de edad y categoría!',
    };
  }, [selectedCategory, calculatedAge, formData.sex, formData.birthDate, ageSubject]);

  /** Cada avance de paso vuelve al tope: el formulario es más alto que la pantalla. */
  const goToStep = (next: WizardStep) => {
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNextToSport = (e: React.FormEvent) => {
    e.preventDefault();

    // El paso 1 valida con `participantSchema`, que es exactamente el conjunto
    // de campos de esta pantalla. Antes había una lista de `.trim()` a mano más
    // un `/^\d{7,8}$/` inline que reimplementaba la regla del DNI: T15 endureció
    // el schema (dígitos repetidos, fecha de nacimiento fuera de rango, largos
    // máximos) y este camino de entrada no se enteraba (R31).
    const validacion = participantSchema.safeParse(formData);
    if (!validacion.success) {
      // Un toast por vez: el primer problema en el orden de los campos.
      toast.error(
        validacion.error.issues[0]?.message ?? 'Revisá los datos del participante',
      );
      return;
    }

    // Con la disciplina ya elegida, el paso 2 no existe: se salta a la
    // confirmación. Pero la compatibilidad de edad y sexo se sigue chequeando
    // —antes la miraba el paso 2, y sin este control pasaría derecho al
    // backend, que contestaría un 400 después del formulario entero.
    if (preselection) {
      if (!categoryCompatibility.valid) {
        toast.error(
          categoryCompatibility.message || 'El participante no entra en esta categoría',
        );
        return;
      }
      goToStep(3);
      return;
    }

    goToStep(2);
  };

  const handleNextToReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.disciplineId) {
      toast.error('Por favor seleccioná una disciplina');
      return;
    }
    if (!formData.categoryId) {
      toast.error('Por favor seleccioná una categoría');
      return;
    }
    if (!categoryCompatibility.valid) {
      toast.error(categoryCompatibility.message || 'La categoría no es compatible con el participante');
      return;
    }
    goToStep(3);
  };

  /** Frente y dorso se pueden subir a la vez: el cambio se aplica sobre lo último. */
  const handleDniSideChange = (side: StagedSide, file: StagedFileRef | null) => {
    setErrorEnvio(null);
    setDni((actual) => withStagedSide(actual, side, file));
  };

  const handleSubmitInscription = async () => {
    setErrorEnvio(null);
    const pendiente = describeSidesNotReady(dni, Date.now());
    if (pendiente) {
      const mensaje = `${pendiente} Subí el DNI (frente y dorso) para poder inscribir.`;
      setErrorEnvio(mensaje);
      toast.error(mensaje);
      return;
    }
    if (!termsAccepted) {
      const mensaje = 'Aceptá el reglamento y la declaración jurada para poder inscribir.';
      setErrorEnvio(mensaje);
      toast.error(mensaje);
      return;
    }

    try {
      const response = await createMutation.mutateAsync({
        dni: formData.dni.trim(),
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        birthDate: formData.birthDate,
        sex: formData.sex,
        phone: formData.phone.trim() || undefined,
        email: formData.email.trim() || undefined,
        locality: formData.locality.trim(),
        department: formData.department,
        address: formData.address.trim() || undefined,
        categoryId: formData.categoryId,
        ...stagedTokens(dni),
      });

      // Recién acá se borra: la inscripción ya existe del lado del servidor.
      borrarBorradorIndividual();
      setBorradorRestaurado(false);
      // El servidor consumió los archivos: los tokens ya no sirven.
      setDni({});
      setCreatedInscription(response);
      goToStep(4);
    } catch (err) {
      logError(`${logScope}.handleSubmitInscription`, err);
      // El toast lo pone `useCreateInscription`; esto queda fijo junto al
      // botón hasta que se corrija algo o se vuelva a intentar. El borrador
      // NO se toca: lo cargado es justo lo que hay que reintentar.
      setErrorEnvio(
        // El recuadro ya dice "No se pudo registrar la inscripción.": acá va qué hacer.
        getFriendlyError(err, 'Revisá los datos e intentá de nuevo.'),
      );
    }
  };

  const handleDownloadQr = () => {
    if (!createdInscription?.qrImage) return;
    const link = document.createElement('a');
    link.href = createdInscription.qrImage;
    link.download = `Credencial-Juegos-Evita-${createdInscription.qrCode}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Código QR descargado correctamente');
  };

  const handleCopyCode = async (code: string): Promise<boolean> => {
    // El toast verde sale **después** de que la promesa resolvió: antes se
    // cantaba el éxito sin esperar nada y el participante se llevaba un
    // portapapeles vacío (R26).
    const copiado = await copiarAlPortapapeles(code, `${logScope}.handleCopyCode`);
    if (copiado) {
      toast.success('Código copiado al portapapeles');
      return true;
    }
    toast.error(MENSAJE_COPIA_FALLIDA);
    return false;
  };

  const handlePrint = () => {
    window.print();
  };

  const handleResetForm = () => {
    setFormData(formularioInicial(preselection));
    setTermsAccepted(false);
    setCreatedInscription(null);
    setDni({});
    setBorradorRestaurado(false);
    setStep(1);
  };

  /** "Descartar el borrador recuperado y empezar de cero." */
  const descartarBorrador = () => {
    borrarBorradorIndividual();
    handleResetForm();
    toast.success('Se descartó la inscripción guardada');
  };

  /**
   * Hay algo cargado que todavía no se envió: lo usa la guardia de salida
   * (`useUnsavedChangesGuard`). Después de inscribir (paso 4) ya no.
   */
  const hayCambiosSinEnviar = step !== 4 && hayCambios;
  const mensajeSalida = storageDisponible
    ? 'Todavía no enviaste la inscripción. Si salís ahora, no queda registrada. Lo que cargaste queda guardado como borrador en este navegador.'
    : 'Todavía no enviaste la inscripción. Si salís ahora, no queda registrada y se pierde lo que cargaste: este navegador no está guardando borradores.';

  /** Desde la confirmación se vuelve al paso anterior, que no siempre es el 2. */
  const handleBackFromReview = () => goToStep(preselection ? 1 : 2);

  /**
   * Los dos botones que cambian de texto según haya o no paso 2.
   *
   * Prometer "Siguiente: Selección Deportiva" y aterrizar en la confirmación
   * es la clase de detalle que hace desconfiar del formulario entero.
   */
  const labels = {
    nextFromPersonalData: preselection
      ? 'Siguiente: Confirmar Inscripción'
      : 'Siguiente: Selección Deportiva',
    backFromReview: preselection ? 'Volver a Datos del Participante' : 'Volver a Disciplina',
  };

  return {
    step,
    setStep,
    labels,
    formData,
    setFormData,
    termsAccepted,
    setTermsAccepted,
    dni,
    dniListo,
    handleDniSideChange,
    createdInscription,
    disciplines,
    availableCategories,
    selectedDiscipline,
    selectedCategory,
    categoryCompatibility,
    calculatedAge,
    loadingDisciplines,
    loadingCategories,
    isSubmitting: createMutation.isPending,
    handleNextToSport,
    handleNextToReview,
    handleBackFromReview,
    handleSubmitInscription,
    handleDownloadQr,
    handleCopyCode,
    handlePrint,
    handleResetForm,
    // Envío
    errorEnvio,
    // Borrador
    borradorRestaurado,
    /** Caras del DNI del borrador que ya habían vencido al restaurarlo. */
    dniVencidoAlRestaurar: restauracion?.dniVencido ?? [],
    descartarBorrador,
    // Salida
    hayCambiosSinEnviar,
    mensajeSalida,
  };
}

export type InscriptionWizard = ReturnType<typeof useInscriptionWizard>;
