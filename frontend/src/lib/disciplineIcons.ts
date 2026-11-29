// ===========================================
// Iconos de disciplina — registro curado
// ===========================================
//
// El admin elige un icono al crear o editar una disciplina; se guarda su
// **clave** (`Discipline.icon`). Este módulo traduce clave → componente +
// etiqueta en castellano.
//
// ⚠️ Espejo de `backend/src/modules/disciplines/discipline-icons.ts`: ese es el
// único lugar donde el backend valida las claves. Si se agrega una clave acá y
// no allá, el alta responde 400.
//
// Donde lucide no tiene el deporte (handball, hockey, ajedrez, judo…) hay un
// SVG propio, con el mismo trazo que lucide: 24×24, `stroke="currentColor"`,
// sin relleno, puntas redondeadas. Se colorea y dimensiona con `className`.
import { createElement, type ComponentType, type ReactElement } from 'react';
import {
  Bike,
  Brain,
  CircleDot,
  Compass,
  Crown,
  Dices,
  Dumbbell,
  Fish,
  Flag,
  Flame,
  Footprints,
  Gamepad2,
  Goal,
  Heart,
  Medal,
  Mountain,
  PersonStanding,
  Sailboat,
  Shield,
  Ship,
  Star,
  Swords,
  Target,
  Timer,
  Trophy,
  Volleyball,
  Waves,
  Zap,
} from 'lucide-react';

export interface DisciplineIconProps {
  className?: string;
}

export type DisciplineIconComponent = ComponentType<DisciplineIconProps>;

/** Icono de trazo propio con la misma gramática visual que lucide. */
function drawn(displayName: string, shapes: ReactElement[]): DisciplineIconComponent {
  const Icon = ({ className }: DisciplineIconProps) =>
    createElement(
      'svg',
      {
        xmlns: 'http://www.w3.org/2000/svg',
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        className,
        'aria-hidden': true,
        focusable: false,
      },
      ...shapes,
    );
  Icon.displayName = displayName;
  return Icon;
}

const path = (key: string, d: string) => createElement('path', { key, d });
const circle = (key: string, cx: number, cy: number, r: number) =>
  createElement('circle', { key, cx, cy, r });

// -------------------------------------------------
// Iconos dibujados (lucide no tiene el deporte)
// -------------------------------------------------

const Basquet = drawn('Basquet', [
  circle('o', 12, 12, 10),
  path('h', 'M2 12h20'),
  path('v', 'M12 2v20'),
  path('l', 'M5 4.5c3 2.5 3 12.5 0 15'),
  path('r', 'M19 4.5c-3 2.5-3 12.5 0 15'),
]);

const Handball = drawn('Handball', [
  circle('b', 15, 12, 6),
  path('s', 'M15 6v12'),
  path('m1', 'M2 8h4'),
  path('m2', 'M1 12h4'),
  path('m3', 'M2 16h4'),
]);

const Hockey = drawn('Hockey', [
  path('stick', 'M4 3l8.5 15H20'),
  path('top', 'M15 7.5c0-.8 1.3-1.5 3-1.5s3 .7 3 1.5-1.3 1.5-3 1.5-3-.7-3-1.5z'),
  path('side', 'M15 7.5V10c0 .8 1.3 1.5 3 1.5s3-.7 3-1.5V7.5'),
]);

const Rugby = drawn('Rugby', [
  createElement('ellipse', {
    key: 'e',
    cx: 12,
    cy: 12,
    rx: 10,
    ry: 6,
    transform: 'rotate(-45 12 12)',
  }),
  path('axis', 'M8.5 15.5l7-7'),
  path('t1', 'M8.5 13.5l2 2'),
  path('t2', 'M11 11l2 2'),
  path('t3', 'M13.5 8.5l2 2'),
]);

const Tenis = drawn('Tenis', [
  circle('o', 12, 12, 10),
  path('l', 'M5.5 4.5c3.5 3 3.5 12 0 15'),
  path('r', 'M18.5 4.5c-3.5 3-3.5 12 0 15'),
]);

const TenisDeMesa = drawn('TenisDeMesa', [
  circle('paddle', 9.5, 9.5, 6.5),
  path('handle', 'M14.5 14.5l5.5 5.5'),
  circle('ball', 19, 5, 1.5),
]);

const Beisbol = drawn('Beisbol', [
  path('bat', 'M20.5 3.5L10 14'),
  path('grip', 'M10 14l-4.5 4.5a1.4 1.4 0 0 0 2 2L12 16'),
  circle('ball', 5.5, 6.5, 2.5),
]);

const Boxeo = drawn('Boxeo', [
  path('glove', 'M7 11V7a4 4 0 0 1 4-4h3a5 5 0 0 1 5 5v5a6 6 0 0 1-6 6h-1a5 5 0 0 1-5-5z'),
  path('thumb', 'M7 11h4'),
  path('cuff', 'M9 19v3h8v-3'),
]);

const Judo = drawn('Judo', [
  path('gi', 'M8 3l4 5 4-5 5 5-2 3-3-2v12H8V9l-3 2-2-3z'),
  path('belt', 'M8 14h8'),
]);

const Ajedrez = drawn('Ajedrez', [
  circle('head', 12, 6, 3),
  path('neck', 'M10 11.5h4'),
  path('body', 'M9 20c0-4 1-6.5 3-8.5 2 2 3 4.5 3 8.5z'),
  path('base', 'M7 20h10'),
]);

// -------------------------------------------------
// Registro
// -------------------------------------------------

export interface DisciplineIconDefinition {
  key: string;
  label: string;
  Icon: DisciplineIconComponent;
}

/**
 * Orden = orden del selector. Primero los deportes, después los genéricos
 * (trofeo, medalla…) para quien no encuentra el suyo.
 */
export const DISCIPLINE_ICONS = [
  { key: 'futbol', label: 'Fútbol', Icon: CircleDot },
  { key: 'voley', label: 'Vóley', Icon: Volleyball },
  { key: 'basquet', label: 'Básquet', Icon: Basquet },
  { key: 'handball', label: 'Handball', Icon: Handball },
  { key: 'hockey', label: 'Hockey', Icon: Hockey },
  { key: 'rugby', label: 'Rugby', Icon: Rugby },
  { key: 'tenis', label: 'Tenis', Icon: Tenis },
  { key: 'tenis-de-mesa', label: 'Tenis de mesa', Icon: TenisDeMesa },
  { key: 'beisbol', label: 'Béisbol y sóftbol', Icon: Beisbol },
  { key: 'ciclismo', label: 'Ciclismo', Icon: Bike },
  { key: 'natacion', label: 'Natación', Icon: Waves },
  { key: 'atletismo', label: 'Atletismo', Icon: Footprints },
  { key: 'gimnasia', label: 'Gimnasia', Icon: PersonStanding },
  { key: 'pesas', label: 'Pesas', Icon: Dumbbell },
  { key: 'boxeo', label: 'Boxeo', Icon: Boxeo },
  { key: 'judo', label: 'Judo y artes marciales', Icon: Judo },
  { key: 'esgrima', label: 'Esgrima', Icon: Swords },
  { key: 'punteria', label: 'Tiro y puntería', Icon: Target },
  { key: 'arco', label: 'Arco y futsal', Icon: Goal },
  { key: 'ajedrez', label: 'Ajedrez', Icon: Ajedrez },
  { key: 'juegos', label: 'Videojuegos', Icon: Gamepad2 },
  { key: 'dados', label: 'Juegos de mesa', Icon: Dices },
  { key: 'mente', label: 'Mente y estrategia', Icon: Brain },
  { key: 'montana', label: 'Montañismo', Icon: Mountain },
  { key: 'orientacion', label: 'Orientación', Icon: Compass },
  { key: 'vela', label: 'Vela', Icon: Sailboat },
  { key: 'remo', label: 'Remo y canotaje', Icon: Ship },
  { key: 'pesca', label: 'Pesca', Icon: Fish },
  { key: 'cronometro', label: 'Cronómetro', Icon: Timer },
  { key: 'bandera', label: 'Bandera', Icon: Flag },
  { key: 'trofeo', label: 'Trofeo', Icon: Trophy },
  { key: 'medalla', label: 'Medalla', Icon: Medal },
  { key: 'corona', label: 'Corona', Icon: Crown },
  { key: 'estrella', label: 'Estrella', Icon: Star },
  { key: 'llama', label: 'Llama', Icon: Flame },
  { key: 'energia', label: 'Energía', Icon: Zap },
  { key: 'corazon', label: 'Corazón', Icon: Heart },
  { key: 'escudo', label: 'Escudo', Icon: Shield },
] as const satisfies readonly DisciplineIconDefinition[];

export type DisciplineIconKey = (typeof DISCIPLINE_ICONS)[number]['key'];

export const DISCIPLINE_ICON_KEYS: readonly DisciplineIconKey[] = DISCIPLINE_ICONS.map(
  (definition) => definition.key,
);

const BY_KEY = new Map<string, DisciplineIconDefinition>(
  DISCIPLINE_ICONS.map((definition) => [definition.key, definition]),
);

export function isDisciplineIconKey(value: unknown): value is DisciplineIconKey {
  return typeof value === 'string' && BY_KEY.has(value);
}

export function getDisciplineIconLabel(key: string): string | undefined {
  return BY_KEY.get(key)?.label;
}

// -------------------------------------------------
// Deducción por nombre (disciplinas sin icono elegido)
// -------------------------------------------------

/** Fragmento del nombre (sin tildes, en minúscula) → clave. Primero gana. */
const NAME_HINTS: ReadonlyArray<readonly [string, DisciplineIconKey]> = [
  ['futbol', 'futbol'],
  ['futsal', 'arco'],
  ['voley', 'voley'],
  ['volley', 'voley'],
  ['basquet', 'basquet'],
  ['basket', 'basquet'],
  ['handball', 'handball'],
  ['hockey', 'hockey'],
  ['rugby', 'rugby'],
  ['tenis de mesa', 'tenis-de-mesa'],
  ['ping', 'tenis-de-mesa'],
  ['tenis', 'tenis'],
  ['beisbol', 'beisbol'],
  ['softbol', 'beisbol'],
  ['atletismo', 'atletismo'],
  ['natacion', 'natacion'],
  ['ciclismo', 'ciclismo'],
  ['tiro', 'punteria'],
  ['esgrima', 'esgrima'],
  ['pesas', 'pesas'],
  ['halterofilia', 'pesas'],
  ['boxeo', 'boxeo'],
  ['judo', 'judo'],
  ['karate', 'judo'],
  ['taekwondo', 'judo'],
  ['ajedrez', 'ajedrez'],
];

/** Minúsculas y sin tildes, para comparar "Fútbol" con "futbol". */
export function normalizeForMatch(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** Icono que se deduce del nombre; `trofeo` si no se reconoce el deporte. */
export function guessDisciplineIconKey(name: string): DisciplineIconKey {
  const normalizado = normalizeForMatch(name);
  const hit = NAME_HINTS.find(([fragmento]) => normalizado.includes(fragmento));
  return hit ? hit[1] : 'trofeo';
}

/**
 * Icono de una disciplina: el elegido por el admin si es una clave conocida;
 * si no (sin elegir o clave retirada), el que se deduce del nombre y por último
 * el trofeo.
 */
export function resolveDisciplineIcon(discipline: {
  icon?: string | null;
  name: string;
}): DisciplineIconDefinition {
  const chosen = discipline.icon ? BY_KEY.get(discipline.icon) : undefined;
  return chosen ?? BY_KEY.get(guessDisciplineIconKey(discipline.name))!;
}
