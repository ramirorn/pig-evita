import { RefreshGrace } from './refresh-grace';

describe('RefreshGrace', () => {
  let t = 1_000;
  const grace = () => new RefreshGrace<string>(30_000, () => t);
  beforeEach(() => {
    t = 1_000;
  });

  it('devuelve lo guardado dentro de la ventana y lo olvida al vencer', async () => {
    const g = grace();
    const k = g.clave('token');
    g.guardar(k, Promise.resolve('sucesor'), 'ua');

    expect(await g.obtener(k, 'ua')).toBe('sucesor');
    t += 30_001;
    expect(g.obtener(k, 'ua')).toBeNull();
    expect(g.tamano).toBe(0);
  });

  it('no aplica a otro User-Agent', () => {
    const g = grace();
    const k = g.clave('token');
    g.guardar(k, Promise.resolve('x'), 'ua');
    expect(g.obtener(k, 'otro')).toBeNull();
  });

  it('olvidar sólo borra si sigue siendo esa promesa', () => {
    const g = grace();
    const k = g.clave('token');
    const p1 = Promise.resolve('1');
    const p2 = Promise.resolve('2');
    g.guardar(k, p1, null);
    g.guardar(k, p2, null);
    g.olvidar(k, p1);
    expect(g.obtener(k, null)).toBe(p2);
  });

  it('no usa el token en claro como clave', () => {
    expect(grace().clave('abc')).not.toContain('abc');
  });
});
