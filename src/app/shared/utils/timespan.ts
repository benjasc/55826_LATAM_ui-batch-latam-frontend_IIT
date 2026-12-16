import { formatDate } from '@angular/common';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Locale fijo: los formatos usados son solo numéricos, no dependen del idioma. */
const FORMAT_LOCALE = 'en-US';
const FULL = 'dd/MM/yyyy HH:mm';
const TIME = 'HH:mm';

/** Duración legible: "< 1 min", "12 min", "1 h 05 min", "2 d 3 h". */
export function formatDuration(ms: number): string {
  if (ms < MINUTE) {
    return '< 1 min';
  }
  if (ms < HOUR) {
    return `${Math.floor(ms / MINUTE)} min`;
  }
  if (ms < DAY) {
    const minutes = Math.floor((ms % HOUR) / MINUTE);
    return `${Math.floor(ms / HOUR)} h ${String(minutes).padStart(2, '0')} min`;
  }
  return `${Math.floor(ms / DAY)} d ${Math.floor((ms % DAY) / HOUR)} h`;
}

export interface Timespan {
  /** "15/12/2026 10:02 → 10:14"; sin término: "15/12/2026 10:02 → —". */
  range: string;
  /** null si no hay término o si el término es anterior al inicio. */
  duration: string | null;
}

/** Inicio (creación del proceso) → término, con la duración entre ambos. Horas locales. */
export function describeTimespan(start: string, end: string | null): Timespan {
  const startDate = new Date(start);
  if (Number.isNaN(startDate.getTime())) {
    return { range: '—', duration: null }; // Fecha de inicio ilegible: no se rompe la tabla.
  }
  const startText = formatDate(startDate, FULL, FORMAT_LOCALE);
  const endDate = end ? new Date(end) : null;

  if (!endDate || Number.isNaN(endDate.getTime())) {
    return { range: `${startText} → —`, duration: null };
  }

  const sameDay = startDate.toDateString() === endDate.toDateString();
  const endText = formatDate(endDate, sameDay ? TIME : FULL, FORMAT_LOCALE);
  const elapsed = endDate.getTime() - startDate.getTime();
  return { range: `${startText} → ${endText}`, duration: elapsed >= 0 ? formatDuration(elapsed) : null };
}
