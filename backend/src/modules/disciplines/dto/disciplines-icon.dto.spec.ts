import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DisciplineType, ResultType } from '@prisma/client';
import { CreateDisciplineDto, UpdateDisciplineDto } from './disciplines.dto';
import { DISCIPLINE_ICON_KEYS } from '../discipline-icons';

const base = {
  name: 'Fútbol 11',
  type: DisciplineType.EQUIPO,
  resultType: ResultType.PUNTOS,
};

describe('Disciplina — icono elegido', () => {
  it('acepta cada clave de la lista permitida', async () => {
    for (const icon of DISCIPLINE_ICON_KEYS) {
      const dto = plainToInstance(CreateDisciplineDto, { ...base, icon });
      expect(await validate(dto)).toHaveLength(0);
    }
  });

  it('el icono es opcional y acepta null para limpiarlo', async () => {
    expect(
      await validate(plainToInstance(CreateDisciplineDto, base)),
    ).toHaveLength(0);
    expect(
      await validate(plainToInstance(UpdateDisciplineDto, { icon: null })),
    ).toHaveLength(0);
  });

  it('rechaza una clave desconocida con mensaje en castellano', async () => {
    const dto = plainToInstance(CreateDisciplineDto, {
      ...base,
      icon: 'unicornio',
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(Object.values(errors[0].constraints ?? {})[0]).toBe(
      'El icono elegido no es válido. Elegí uno de la lista.',
    );
  });

  it('las claves son únicas', () => {
    expect(new Set(DISCIPLINE_ICON_KEYS).size).toBe(
      DISCIPLINE_ICON_KEYS.length,
    );
  });
});
