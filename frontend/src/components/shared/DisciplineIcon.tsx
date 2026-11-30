// ===========================================
// DisciplineIcon — el icono de una disciplina
// ===========================================
//
// Elegido por el admin (`icon`); si no hay, se deduce del nombre y por último
// cae al trofeo. Es decorativo: el nombre de la disciplina siempre está al lado.
import { resolveDisciplineIcon } from '@/lib/disciplineIcons';

interface DisciplineIconProps {
  discipline: { icon?: string | null; name: string };
  className?: string;
}

export function DisciplineIcon({ discipline, className = 'w-6 h-6' }: DisciplineIconProps) {
  const { Icon } = resolveDisciplineIcon(discipline);
  return <Icon className={className} />;
}
