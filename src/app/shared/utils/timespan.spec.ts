import { describeTimespan, formatDuration } from './timespan';

/** Fecha en hora local (el test no depende de la zona horaria de la máquina). */
const at = (day: number, hour: number, minute: number) => new Date(2026, 11, day, hour, minute).toISOString();

describe('formatDuration', () => {
  it('menos de un minuto', () => expect(formatDuration(30_000)).toBe('< 1 min'));
  it('minutos', () => expect(formatDuration(12 * 60_000)).toBe('12 min'));
  it('horas con minutos en 2 dígitos', () => expect(formatDuration(65 * 60_000)).toBe('1 h 05 min'));
  it('días y horas', () => expect(formatDuration((2 * 24 + 3) * 3_600_000)).toBe('2 d 3 h'));
});

describe('describeTimespan', () => {
  it('mismo día: el término muestra solo la hora', () => {
    expect(describeTimespan(at(15, 10, 2), at(15, 10, 14))).toEqual({
      range: '15/12/2026 10:02 → 10:14',
      duration: '12 min',
    });
  });

  it('cruza la medianoche: el término muestra la fecha completa', () => {
    expect(describeTimespan(at(15, 23, 50), at(16, 0, 10))).toEqual({
      range: '15/12/2026 23:50 → 16/12/2026 00:10',
      duration: '20 min',
    });
  });

  it('sin término: solo el inicio, sin duración', () => {
    expect(describeTimespan(at(15, 10, 2), null)).toEqual({ range: '15/12/2026 10:02 → —', duration: null });
  });

  it('un término inválido se trata como sin término', () => {
    expect(describeTimespan(at(15, 10, 2), 'no-es-fecha')).toEqual({ range: '15/12/2026 10:02 → —', duration: null });
  });

  it('un inicio inválido no rompe la fila: muestra "—" sin duración', () => {
    expect(describeTimespan('no-es-fecha', at(15, 10, 14))).toEqual({ range: '—', duration: null });
  });

  it('término anterior al inicio: muestra el rango sin duración', () => {
    expect(describeTimespan(at(15, 10, 2), at(15, 9, 58))).toEqual({
      range: '15/12/2026 10:02 → 09:58',
      duration: null,
    });
  });
});
