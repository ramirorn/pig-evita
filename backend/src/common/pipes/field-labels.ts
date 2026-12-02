// ===========================================
// Nombres de campo en castellano
// ===========================================
//
// Los DTO usan nombres de propiedad (`startDate`, `teamId`). Para que un error
// de validación le hable a la persona y no al programador, este mapa traduce
// cada propiedad conocida a `[artículo, nombre]`: "la fecha de inicio". Lo usan
// el pipe de validación y el filtro de excepciones (error de unicidad).
//
// Una propiedad que no está acá no rompe nada: se muestra tal cual entre «».
// ===========================================

type Articulo = 'el' | 'la' | 'los' | 'las';

export const ETIQUETAS_CAMPO: Readonly<Record<string, [Articulo, string]>> = {
  abreEn: ['la', 'fecha de apertura'],
  accessToken: ['el', 'token de acceso'],
  action: ['la', 'acción'],
  activa: ['la', 'opción activa'],
  activo: ['el', 'estado activo'],
  address: ['la', 'dirección'],
  ageCriterion: ['el', 'criterio de edad'],
  anio: ['el', 'año'],
  athletes: ['los', 'deportistas'],
  audiencia: ['la', 'audiencia'],
  ayuda: ['el', 'texto de ayuda'],
  birthDate: ['la', 'fecha de nacimiento'],
  campaignId: ['la', 'campaña'],
  capacity: ['la', 'capacidad'],
  categories: ['las', 'categorías'],
  category: ['la', 'categoría'],
  categoryId: ['la', 'categoría'],
  cierraEn: ['la', 'fecha de cierre'],
  config: ['la', 'configuración'],
  content: ['el', 'contenido'],
  data: ['los', 'datos del resultado'],
  definicion: ['la', 'definición'],
  delegations: ['las', 'delegaciones'],
  demographics: ['los', 'datos demográficos'],
  department: ['el', 'departamento'],
  departmentId: ['el', 'departamento'],
  departments: ['los', 'departamentos'],
  descripcion: ['la', 'descripción'],
  description: ['la', 'descripción'],
  desde: ['la', 'fecha de inicio'],
  discipline: ['la', 'disciplina'],
  disciplineId: ['la', 'disciplina'],
  disciplineType: ['el', 'tipo de disciplina'],
  disciplines: ['las', 'disciplinas'],
  dni: ['el', 'DNI'],
  dniDorsoToken: ['el', 'dorso del DNI'],
  dniFrenteToken: ['el', 'frente del DNI'],
  documentType: ['el', 'tipo de documento'],
  email: ['el', 'correo electrónico'],
  endDate: ['la', 'fecha de fin'],
  entity: ['la', 'entidad'],
  entityId: ['el', 'identificador de la entidad'],
  etapa: ['la', 'etapa'],
  excerpt: ['el', 'resumen'],
  file: ['el', 'archivo'],
  firstName: ['el', 'nombre'],
  format: ['el', 'formato'],
  fromDate: ['la', 'fecha de inicio'],
  hasta: ['la', 'fecha de fin'],
  icon: ['el', 'ícono'],
  id: ['el', 'identificador'],
  imageKey: ['la', 'imagen'],
  inscriptionId: ['la', 'inscripción'],
  institution: ['la', 'institución'],
  isActive: ['el', 'estado activo'],
  isCaptain: ['la', 'condición de capitán'],
  isExternal: ['la', 'condición de externo'],
  isPublished: ['el', 'estado de publicación'],
  isSubstitute: ['la', 'condición de suplente'],
  isWinner: ['la', 'condición de ganador'],
  kind: ['el', 'tipo'],
  lastInitial: ['la', 'inicial del apellido'],
  lastName: ['el', 'apellido'],
  latitude: ['la', 'latitud'],
  limit: ['el', 'límite de resultados'],
  localities: ['las', 'localidades'],
  locality: ['la', 'localidad'],
  localityId: ['la', 'localidad'],
  longitude: ['la', 'longitud'],
  mapsUrl: ['el', 'link de Google Maps'],
  maxAge: ['la', 'edad máxima'],
  maxBirthYear: ['el', 'año de nacimiento máximo'],
  maxLength: ['el', 'largo máximo'],
  maxParticipants: ['el', 'máximo de participantes'],
  maxPlayers: ['el', 'máximo de jugadores'],
  maxSuplentes: ['el', 'máximo de suplentes'],
  maximum: ['el', 'valor máximo'],
  members: ['los', 'integrantes'],
  message: ['el', 'mensaje'],
  minAge: ['la', 'edad mínima'],
  minBirthYear: ['el', 'año de nacimiento mínimo'],
  minLength: ['el', 'largo mínimo'],
  minPlayers: ['el', 'mínimo de jugadores'],
  minimum: ['el', 'valor mínimo'],
  name: ['el', 'nombre'],
  nombre: ['el', 'nombre'],
  notes: ['las', 'notas'],
  obligatoria: ['la', 'obligatoriedad'],
  opciones: ['las', 'opciones'],
  optionIds: ['las', 'opciones elegidas'],
  orden: ['el', 'orden'],
  page: ['la', 'página'],
  pageSize: ['el', 'tamaño de página'],
  participant: ['el', 'participante'],
  participantId: ['el', 'participante'],
  participantIds: ['los', 'participantes'],
  password: ['la', 'contraseña'],
  phone: ['el', 'teléfono'],
  por: ['el', 'criterio de cruce'],
  position: ['la', 'posición'],
  pregunta: ['la', 'pregunta'],
  qrCode: ['el', 'código QR'],
  questionId: ['la', 'pregunta'],
  ranking: ['la', 'posición final'],
  rejectionNote: ['el', 'motivo del rechazo'],
  respuestas: ['las', 'respuestas'],
  resultId: ['el', 'resultado'],
  resultType: ['el', 'tipo de resultado'],
  role: ['el', 'rol'],
  rules: ['las', 'reglas'],
  scoreData: ['los', 'datos del puntaje'],
  search: ['la', 'búsqueda'],
  sex: ['el', 'sexo'],
  sexo: ['el', 'sexo'],
  shirtNumber: ['el', 'número de camiseta'],
  sortBy: ['el', 'criterio de orden'],
  sortOrder: ['el', 'sentido del orden'],
  stage: ['la', 'etapa'],
  startDate: ['la', 'fecha de inicio'],
  status: ['el', 'estado'],
  team: ['el', 'equipo'],
  teamId: ['el', 'equipo'],
  teamIds: ['los', 'equipos'],
  teamName: ['el', 'nombre del equipo'],
  teamSize: ['el', 'tamaño del equipo'],
  texto: ['el', 'texto'],
  title: ['el', 'título'],
  titulares: ['los', 'titulares'],
  titulo: ['el', 'título'],
  toDate: ['la', 'fecha de fin'],
  type: ['el', 'tipo'],
  userId: ['el', 'usuario'],
  valor: ['el', 'valor'],
  venueId: ['la', 'sede'],
  ventana: ['la', 'ventana'],
  zona: ['la', 'zona'],
  zone: ['la', 'zona'],
};

/** Última parte de un camino (`items.0.startDate` → `startDate`). */
export function propiedadFinal(camino: string): string {
  const partes = camino.split('.').filter((p) => p && !/^\d+$/.test(p));
  return partes[partes.length - 1] ?? camino;
}

/**
 * Deja una propiedad lista para mostrarla: sólo caracteres de identificador,
 * con tope de largo, así lo que mandó el cliente no se refleja a ciegas.
 */
export function propiedadSegura(prop: string): string {
  return prop.replace(/[^\w.\-áéíóúñÁÉÍÓÚÑ]/g, '').slice(0, 60);
}

/** Nombre del campo sin artículo ("fecha de inicio"), o la propiedad tal cual. */
export function nombreCampo(camino: string): string {
  const prop = propiedadFinal(camino);
  return ETIQUETAS_CAMPO[prop]?.[1] ?? propiedadSegura(prop);
}

/** Sujeto de una oración con mayúscula inicial: "La fecha de inicio". */
export function sujetoCampo(camino: string, cadaElemento = false): string {
  const prop = propiedadFinal(camino);
  const etiqueta = ETIQUETAS_CAMPO[prop];
  if (cadaElemento) return `Cada elemento de «${nombreCampo(camino)}»`;
  if (!etiqueta) return `El campo «${propiedadSegura(prop)}»`;
  const frase = `${etiqueta[0]} ${etiqueta[1]}`;
  return frase.charAt(0).toUpperCase() + frase.slice(1);
}
