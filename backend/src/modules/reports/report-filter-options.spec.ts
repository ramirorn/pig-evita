import type { Alcance } from '../../common/scope';
import type { ReportContext } from './definitions/report-context';
import {
  igualSinMayusculas,
  opcionesFiltrosReporte,
} from './report-filter-options';

function contexto(
  participantes: { department: string; locality: string }[],
  equipos: { department: string; locality: string }[],
) {
  const wherePart = jest.fn(() => ({ marca: 'participantes' }));
  const whereTeam = jest.fn(() => ({ marca: 'equipos' }));
  const ctx = {
    prisma: {
      participant: { findMany: jest.fn(() => Promise.resolve(participantes)) },
      team: { findMany: jest.fn(() => Promise.resolve(equipos)) },
    },
    scope: { whereParticipant: wherePart, whereTeam },
  } as unknown as ReportContext;
  return { ctx, wherePart, whereTeam };
}

describe('opcionesFiltrosReporte', () => {
  it('devuelve sólo valores presentes, sin repetidos y ordenados en castellano', async () => {
    const { ctx } = contexto(
      [
        { department: 'Pilcomayo', locality: 'Clorinda' },
        { department: 'Formosa', locality: 'Ñandú' },
        { department: 'Formosa', locality: 'Formosa' },
        { department: ' pilcomayo ', locality: 'clorinda' },
        { department: 'Formosa', locality: '' },
      ],
      [{ department: 'Pirané', locality: 'Pirané' }],
    );
    const r = await opcionesFiltrosReporte(ctx, { tipo: 'PROVINCIAL' });
    expect(r.departments).toEqual(['Formosa', 'Pilcomayo', 'Pirané']);
    expect(r.localities).toEqual([
      { name: 'Clorinda', department: 'Pilcomayo' },
      { name: 'Formosa', department: 'Formosa' },
      { name: 'Ñandú', department: 'Formosa' },
      { name: 'Pirané', department: 'Pirané' },
    ]);
  });

  it('respeta el alcance territorial', async () => {
    const { ctx, wherePart, whereTeam } = contexto([], []);
    const alcance: Alcance = {
      tipo: 'DEPARTAMENTOS',
      departamentos: ['Formosa'],
    };
    await opcionesFiltrosReporte(ctx, alcance);
    expect(wherePart).toHaveBeenCalledWith(alcance);
    expect(whereTeam).toHaveBeenCalledWith(alcance);
  });

  it('el filtro es de igualdad exacta sin distinguir mayúsculas', () => {
    expect(igualSinMayusculas(' Clorinda ')).toEqual({
      equals: 'Clorinda',
      mode: 'insensitive',
    });
  });
});
