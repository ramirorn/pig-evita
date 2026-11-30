// ===========================================
// Iconos que el admin puede elegir para una disciplina
// ===========================================
//
// ⚠️ Espejo de `frontend/src/lib/disciplineIcons.ts`: el frontend dibuja cada
// clave con un componente y le pone etiqueta. Si se agrega o se saca una clave
// acá, hay que hacer lo mismo allá (y al revés), o el formulario ofrecería una
// clave que el backend rechaza.
export const DISCIPLINE_ICON_KEYS = [
  'futbol',
  'voley',
  'basquet',
  'handball',
  'hockey',
  'rugby',
  'tenis',
  'tenis-de-mesa',
  'beisbol',
  'ciclismo',
  'natacion',
  'atletismo',
  'gimnasia',
  'pesas',
  'boxeo',
  'judo',
  'esgrima',
  'punteria',
  'arco',
  'ajedrez',
  'juegos',
  'dados',
  'mente',
  'montana',
  'orientacion',
  'vela',
  'remo',
  'pesca',
  'cronometro',
  'bandera',
  'trofeo',
  'medalla',
  'corona',
  'estrella',
  'llama',
  'energia',
  'corazon',
  'escudo',
] as const;

export type DisciplineIconKey = (typeof DISCIPLINE_ICON_KEYS)[number];

export function isDisciplineIconKey(
  value: unknown,
): value is DisciplineIconKey {
  return (
    typeof value === 'string' &&
    (DISCIPLINE_ICON_KEYS as readonly string[]).includes(value)
  );
}
