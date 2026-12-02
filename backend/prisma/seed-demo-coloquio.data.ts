// ===========================================
// Data for the final colloquium demo seed
// ===========================================
//
// Kept apart from seed-demo-coloquio.ts so the script reads as steps and this
// file reads as a catalog. Everything here is demo data, except the news: those
// are real articles from official Formosa sites, linked (not copied) the same
// way the portal sync stores them — headline, a summary written by the team,
// the article's photo URL and a link to the original.
import { DisciplineType, ResultType, Sex } from '@prisma/client';

/** Venue photos (prisma/demo-assets/sedes), keyed by the base seed venue ids. */
export const FOTOS_DE_SEDES: Array<{ venueId: string; archivo: string }> = [
  {
    // Club Sportivo Gral. San Martín
    venueId: '33333333-3333-3333-3333-333333333333',
    archivo: 'club-sportivo-san-martin.webp',
  },
  {
    // Estadio Cincuentenario
    venueId: '11111111-1111-1111-1111-111111111111',
    archivo: 'estadio-cincuentenario.jpg',
  },
  {
    // Polideportivo Policial
    venueId: '22222222-2222-2222-2222-222222222222',
    archivo: 'polideportivo-policial.webp',
  },
];

/** Icons for the disciplines the base seed already loads. */
export const ICONOS_BASE: Record<string, string> = {
  'Fútbol 11': 'futbol',
  Atletismo: 'atletismo',
  Ajedrez: 'ajedrez',
};

export type DisciplinaNueva = {
  name: string;
  type: DisciplineType;
  resultType: ResultType;
  icon: string;
  sortOrder: number;
  minPlayers?: number;
  maxPlayers?: number;
  titulares?: number;
  maxSuplentes?: number;
};

/**
 * New disciplines. For team sports `minPlayers`/`maxPlayers` is the rule on
 * the court and `titulares`/`maxSuplentes` the roster loaded at inscription
 * (see the schema): here the roster total matches the court maximum.
 */
export const DISCIPLINAS_NUEVAS: DisciplinaNueva[] = [
  {
    name: 'Vóley',
    type: DisciplineType.EQUIPO,
    resultType: ResultType.SETS,
    icon: 'voley',
    sortOrder: 4,
    minPlayers: 6,
    maxPlayers: 12,
    titulares: 6,
    maxSuplentes: 6,
  },
  {
    name: 'Básquet',
    type: DisciplineType.EQUIPO,
    resultType: ResultType.PUNTOS,
    icon: 'basquet',
    sortOrder: 5,
    minPlayers: 5,
    maxPlayers: 12,
    titulares: 5,
    maxSuplentes: 7,
  },
  {
    name: 'Handball',
    type: DisciplineType.EQUIPO,
    resultType: ResultType.GOLES,
    icon: 'handball',
    sortOrder: 6,
    minPlayers: 7,
    maxPlayers: 14,
    titulares: 7,
    maxSuplentes: 7,
  },
  {
    name: 'Natación',
    type: DisciplineType.INDIVIDUAL,
    resultType: ResultType.TIEMPO,
    icon: 'natacion',
    sortOrder: 7,
  },
  {
    name: 'Tenis de mesa',
    type: DisciplineType.INDIVIDUAL,
    resultType: ResultType.SETS,
    icon: 'tenis-de-mesa',
    sortOrder: 8,
  },
  {
    name: 'Judo',
    type: DisciplineType.INDIVIDUAL,
    resultType: ResultType.POSICIONES,
    icon: 'judo',
    sortOrder: 9,
  },
];

/**
 * New categories (age at inscription, like the base seed). Team categories
 * carry how many teams to create; individual ones, how many athletes.
 */
export type CategoriaNueva = {
  disciplina: string;
  name: string;
  minAge: number;
  maxAge: number;
  sex: Sex;
  /** Team sports: number of teams. */
  equipos?: number;
  /** Individual sports: number of athletes. */
  atletas?: number;
};

export const CATEGORIAS_NUEVAS: CategoriaNueva[] = [
  // Disciplines the base seed already has
  {
    disciplina: 'Fútbol 11',
    name: 'Sub-16 Masculino',
    minAge: 14,
    maxAge: 16,
    sex: Sex.MASCULINO,
    equipos: 6,
  },
  {
    disciplina: 'Atletismo',
    name: 'Sub-16 Femenino',
    minAge: 14,
    maxAge: 16,
    sex: Sex.FEMENINO,
    atletas: 80,
  },
  {
    disciplina: 'Atletismo',
    name: 'Sub-16 Masculino',
    minAge: 14,
    maxAge: 16,
    sex: Sex.MASCULINO,
    atletas: 80,
  },
  {
    disciplina: 'Ajedrez',
    name: 'Sub-14 Mixto',
    minAge: 12,
    maxAge: 14,
    sex: Sex.MIXTO,
    atletas: 70,
  },
  // New disciplines
  {
    disciplina: 'Vóley',
    name: 'Sub-14 Femenino',
    minAge: 12,
    maxAge: 14,
    sex: Sex.FEMENINO,
    equipos: 6,
  },
  {
    disciplina: 'Vóley',
    name: 'Sub-14 Masculino',
    minAge: 12,
    maxAge: 14,
    sex: Sex.MASCULINO,
    equipos: 6,
  },
  {
    disciplina: 'Vóley',
    name: 'Sub-16 Femenino',
    minAge: 14,
    maxAge: 16,
    sex: Sex.FEMENINO,
    equipos: 6,
  },
  {
    disciplina: 'Vóley',
    name: 'Sub-16 Masculino',
    minAge: 14,
    maxAge: 16,
    sex: Sex.MASCULINO,
    equipos: 6,
  },
  {
    disciplina: 'Básquet',
    name: 'Sub-15 Femenino',
    minAge: 13,
    maxAge: 15,
    sex: Sex.FEMENINO,
    equipos: 6,
  },
  {
    disciplina: 'Básquet',
    name: 'Sub-15 Masculino',
    minAge: 13,
    maxAge: 15,
    sex: Sex.MASCULINO,
    equipos: 6,
  },
  {
    disciplina: 'Handball',
    name: 'Sub-14 Femenino',
    minAge: 12,
    maxAge: 14,
    sex: Sex.FEMENINO,
    equipos: 5,
  },
  {
    disciplina: 'Handball',
    name: 'Sub-14 Masculino',
    minAge: 12,
    maxAge: 14,
    sex: Sex.MASCULINO,
    equipos: 5,
  },
  {
    disciplina: 'Natación',
    name: 'Sub-14 Femenino',
    minAge: 12,
    maxAge: 14,
    sex: Sex.FEMENINO,
    atletas: 50,
  },
  {
    disciplina: 'Natación',
    name: 'Sub-14 Masculino',
    minAge: 12,
    maxAge: 14,
    sex: Sex.MASCULINO,
    atletas: 50,
  },
  {
    disciplina: 'Tenis de mesa',
    name: 'Sub-14 Mixto',
    minAge: 12,
    maxAge: 14,
    sex: Sex.MIXTO,
    atletas: 45,
  },
  {
    disciplina: 'Tenis de mesa',
    name: 'Sub-16 Mixto',
    minAge: 14,
    maxAge: 16,
    sex: Sex.MIXTO,
    atletas: 45,
  },
  {
    disciplina: 'Judo',
    name: 'Sub-16 Femenino',
    minAge: 14,
    maxAge: 16,
    sex: Sex.FEMENINO,
    atletas: 40,
  },
  {
    disciplina: 'Judo',
    name: 'Sub-16 Masculino',
    minAge: 14,
    maxAge: 16,
    sex: Sex.MASCULINO,
    atletas: 40,
  },
];

/**
 * Where the new athletes come from. The weight follows population roughly:
 * the capital and Clorinda lead, then the larger towns, then a long tail.
 * Names and departments match the base seed geography catalog, and every name
 * resolves on the participation map (directly or through its aliases).
 */
export const LOCALIDADES_PONDERADAS: Array<{
  locality: string;
  department: string;
  peso: number;
}> = [
  { locality: 'Formosa', department: 'Formosa', peso: 34 },
  { locality: 'Clorinda', department: 'Pilcomayo', peso: 12 },
  { locality: 'Pirané', department: 'Pirané', peso: 5 },
  { locality: 'El Colorado', department: 'Pirané', peso: 4 },
  { locality: 'Las Lomitas', department: 'Patiño', peso: 4 },
  { locality: 'Ibarreta', department: 'Patiño', peso: 3.5 },
  { locality: 'Ingeniero Juárez', department: 'Matacos', peso: 3.5 },
  { locality: 'Comandante Fontana', department: 'Patiño', peso: 3 },
  { locality: 'Laguna Blanca', department: 'Pilcomayo', peso: 3 },
  { locality: 'Estanislao del Campo', department: 'Patiño', peso: 2 },
  { locality: 'Pozo del Tigre', department: 'Patiño', peso: 2 },
  { locality: 'Palo Santo', department: 'Pirané', peso: 2 },
  { locality: 'Laguna Yema', department: 'Bermejo', peso: 2 },
  { locality: 'Herradura', department: 'Laishí', peso: 1.5 },
  { locality: 'Villa Escolar', department: 'Laishí', peso: 1.5 },
  { locality: 'Misión Tacaaglé', department: 'Pilcomayo', peso: 1.5 },
  { locality: 'Gran Guardia', department: 'Formosa', peso: 1.5 },
  { locality: 'Mojón de Fierro', department: 'Formosa', peso: 1.5 },
  { locality: 'San Hilario', department: 'Formosa', peso: 1 },
  { locality: 'Villa del Carmen', department: 'Formosa', peso: 1 },
  { locality: 'Mariano Boedo', department: 'Formosa', peso: 1 },
  { locality: 'El Espinillo', department: 'Pilcomayo', peso: 1 },
  { locality: 'Subteniente Perín', department: 'Patiño', peso: 1 },
  { locality: 'Villa General Güemes', department: 'Patiño', peso: 1 },
  { locality: 'Mayor Vicente Villafañe', department: 'Pirané', peso: 1 },
  { locality: 'Los Chiriguanos', department: 'Bermejo', peso: 1 },
  { locality: 'Pozo de Maza', department: 'Bermejo', peso: 1 },
  { locality: 'Laguna Naick Neck', department: 'Pilagás', peso: 1 },
  { locality: 'El Potrillo', department: 'Ramón Lista', peso: 0.8 },
  { locality: 'Tatané', department: 'Laishí', peso: 0.7 },
  { locality: 'Palma Sola', department: 'Pilcomayo', peso: 0.7 },
  { locality: 'Tres Lagunas', department: 'Pilcomayo', peso: 0.6 },
];

/** Team nicknames: "<apodo> de <localidad>". */
export const APODOS_DE_EQUIPO = [
  'Yaguaretés',
  'Carpinchos',
  'Tatúes',
  'Surubíes',
  'Dorados',
  'Pacúes',
  'Tucanes',
  'Ñandúes',
  'Halcones',
  'Garzas',
  'Coatíes',
  'Tapires',
  'Zorros',
  'Teros',
  'Pumas',
  'Lapachos',
];

export type NoticiaOficial = {
  title: string;
  /** yyyy-mm-dd, as published. */
  publishedAt: string;
  /** Summary written by the team (the article body is not copied). */
  summary: string;
  sourceUrl: string;
  sourceName: string;
  imageUrl: string;
};

/**
 * Real articles from official sites (formosa.gob.ar, Deportes section, and
 * Agenfor, the provincial news agency). Every page and image answered 200
 * when this list was built (2026-12-02). The images are linked, not copied:
 * the news cards need internet to show them.
 */
export const NOTICIAS_OFICIALES: NoticiaOficial[] = [
  {
    title:
      'Juegos Evita Formoseños: En Laguna Blanca comenzaron las Finales Provinciales',
    publishedAt: '2024-08-27',
    summary:
      'Comenzaron las finales provinciales de la primera edición de los Juegos Evita Formoseños con el fútbol de campo Sub-18 masculino en Laguna Blanca, donde el equipo local ganó el partido inaugural. La Secretaría de Deportes destacó que el certamen busca abrir oportunidades deportivas en todas las localidades.',
    sourceUrl:
      'https://agenfor.com.ar/2024/08/juegos-evita-arranco-el-provincial-en-laguna-blanca/',
    sourceName: 'Agenfor',
    imageUrl:
      'https://agenfor.com.ar/wp-content/uploads/2024/08/5073758129803603108.jpg',
  },
  {
    title: 'Formosa se llevó el 3x3',
    publishedAt: '2024-09-11',
    summary:
      'La final provincial de básquet 3x3 Sub-16 se jugó entre el estadio Centenario y el playón del Polideportivo Cincuentenario. Formosa capital, representada por el Club Sarmiento, ganó en las ramas femenina y masculina.',
    sourceUrl:
      'https://www.formosa.gob.ar/noticia/32495/905/formosa_se_llevo_el_3x3',
    sourceName: 'Portal oficial de Formosa',
    imageUrl:
      'https://archivos.formosa.gob.ar/media/uploads/imagenes_noticias/imagen_noticia_1726073382-0.jpg',
  },
  {
    title: 'Dos premios para Formosa',
    publishedAt: '2024-10-19',
    summary:
      'El provincial de vóley Sub-18 se disputó en el Polideportivo Cincuentenario con nueve equipos por rama. La capital ganó los dos títulos: el Club San Martín en mujeres y Policial en varones.',
    sourceUrl:
      'https://www.formosa.gob.ar/noticia/32618/905/dos_premios_para_formosa',
    sourceName: 'Portal oficial de Formosa',
    imageUrl:
      'https://archivos.formosa.gob.ar/media/uploads/imagenes_noticias/imagen_noticia_1729365470-0.jpg',
  },
  {
    title: 'Formosa lista para sus Juegos Evita',
    publishedAt: '2025-05-31',
    summary:
      'Con la presencia del gobernador, el Polideportivo Cincuentenario fue sede del lanzamiento de la segunda edición de los Juegos Evita Formoseños. El programa, financiado por la provincia, prevé 40 disciplinas para deportistas de todo el territorio durante 2025.',
    sourceUrl:
      'https://www.formosa.gob.ar/noticia/33196/905/formosa_lista_para_sus_juegos_evita',
    sourceName: 'Portal oficial de Formosa',
    imageUrl:
      'https://archivos.formosa.gob.ar/media/uploads/imagenes_noticias/imagen_noticia_1748743855-0.jpg',
  },
  {
    title: 'El vóley sub 15 fue de Formosa',
    publishedAt: '2025-09-06',
    summary:
      'El provincial de vóley Sub-15 se definió en el Polideportivo Cincuentenario, con nueve equipos por rama divididos en zonas. Los campeones fueron dos equipos de la capital: Independencia Star en femenino y Policial en masculino.',
    sourceUrl: 'https://agenfor.com.ar/2025/09/el-voley-sub-15-fue-de-formosa/',
    sourceName: 'Agenfor',
    imageUrl:
      'https://agenfor.com.ar/wp-content/uploads/2025/09/policial-scaled.jpg',
  },
  {
    title: 'Siete Palmas y El Espinillo premiados',
    publishedAt: '2025-09-27',
    summary:
      'La final provincial de tenis de mesa reunió en el Polideportivo Cincuentenario a jugadores de seis localidades. Los títulos individuales fueron para una deportista de Siete Palmas y un jugador de El Espinillo.',
    sourceUrl:
      'https://agenfor.com.ar/2025/09/siete-palmas-y-el-espinillo-premiados/',
    sourceName: 'Agenfor',
    imageUrl:
      'https://agenfor.com.ar/wp-content/uploads/2025/09/tenismesa-scaled.jpg',
  },
  {
    title:
      'Concluyeron con éxito los Juegos Evita Formoseños para adultos mayores',
    publishedAt: '2025-10-14',
    summary:
      'El estadio Cincuentenario recibió las finales y la premiación de la categoría de adultos mayores. Las seis disciplinas, entre ellas tenis de mesa, truco y newcom, tuvieron ganadores de Formosa capital, El Colorado y Pirané.',
    sourceUrl:
      'https://agenfor.com.ar/2025/10/concluyeron-con-exito-los-juegos-evita-formosenos-para-los-adultos-mayores/',
    sourceName: 'Agenfor',
    imageUrl:
      'https://agenfor.com.ar/wp-content/uploads/2025/10/Juegos-Evita-Formosenos-para-los-adultos-3.jpg',
  },
  {
    title:
      'Quedó oficialmente inaugurada la tercera edición de los Juegos Evita Formoseños 2026',
    publishedAt: '2026-05-15',
    summary:
      'La Secretaría de Deportes y Recreación Comunitaria lanzó la tercera edición de los Juegos Evita Formoseños. La edición 2026 suma 40 disciplinas, deporte adaptado y categorías desde los 12 años hasta los mayores de 60.',
    sourceUrl:
      'https://agenfor.com.ar/2026/05/quedo-oficialmente-inaugurada-la-tercera-edicion-de-los-juegos-evita-formosenos-2026/',
    sourceName: 'Agenfor',
    imageUrl:
      'https://agenfor.com.ar/wp-content/uploads/2026/05/WhatsApp-Image-2026-05-15-at-8.59.00-PM-1.jpeg',
  },
  {
    title: 'Güemes y Formosa se llevaron el primer Provincial',
    publishedAt: '2026-08-22',
    summary:
      'El vóley Sub-16 abrió las finales provinciales de 2026 con tres jornadas en el Polideportivo Cincuentenario. General Güemes ganó en la rama masculina y Formosa capital en la femenina.',
    sourceUrl:
      'https://www.formosa.gob.ar/noticia/34675/905/guemes_y_formosa_se_llevaron_el_primer_provincial',
    sourceName: 'Portal oficial de Formosa',
    imageUrl:
      'https://archivos.formosa.gob.ar/media/uploads/imagenes_noticias/imagen_noticia_3f986a918df84a512f8c033481810fb7-0.jpg',
  },
  {
    title:
      'Juegos Evita Formoseños: Hymcaya se llevó los provinciales de hockey',
    publishedAt: '2026-09-09',
    summary:
      'La final provincial de hockey se jugó en dos jornadas en el Microestadio de la Ciudad Deportiva, con equipos de la capital y del interior. Hymcaya ganó en las dos ramas y repitió el título de años anteriores.',
    sourceUrl:
      'https://agenfor.com.ar/2026/09/juegos-evita-formosenos-hymcaya-se-llevo-los-provinciales-de-hockey/',
    sourceName: 'Agenfor',
    imageUrl:
      'https://agenfor.com.ar/wp-content/uploads/2026/09/hymcaya-fem-scaled.jpg',
  },
  {
    title: 'Título por dos para Formosa',
    publishedAt: '2026-10-21',
    summary:
      'El provincial de básquet Sub-15, último de los deportes de conjunto de 2026, se jugó en el Polideportivo Cincuentenario. Los equipos del Club Sarmiento, por la capital, fueron campeones en femenino y en masculino.',
    sourceUrl:
      'https://www.formosa.gob.ar/noticia/35144/905/titulo_por_dos_para_formosa',
    sourceName: 'Portal oficial de Formosa',
    imageUrl:
      'https://archivos.formosa.gob.ar/media/uploads/imagenes_noticias/imagen_noticia_872a126ac301085ae72e16435485b4b6-0.jpg',
  },
  {
    title: 'Con acuatlón se cerró el año',
    publishedAt: '2026-11-12',
    summary:
      'Una prueba provincial de acuatlón cerró el calendario 2026, después de cinco meses de competencias que empezaron en cada municipio. La carrera combinó natación en la piscina olímpica y pedestrismo en la pista del Centro de Educación Física N° 1.',
    sourceUrl:
      'https://www.formosa.gob.ar/noticia/35269/905/con_acuatlon_se_cerro_el_ano',
    sourceName: 'Portal oficial de Formosa',
    imageUrl:
      'https://archivos.formosa.gob.ar/media/uploads/imagenes_noticias/imagen_noticia_11bd45aadfd267f0f8edb87abc7c226b-0.jpg',
  },
];
