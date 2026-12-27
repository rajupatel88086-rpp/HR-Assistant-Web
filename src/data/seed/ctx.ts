import { addDays, mulberry32, parseISO, todayISO } from '../../lib/utils';

export const TODAY = todayISO();
export const NOW = new Date();
export const YEAR = NOW.getFullYear();
export const rng = mulberry32(20261226);

/** Date string offset from today. */
export const d = (off: number) => addDays(TODAY, off);

/** ISO timestamp offset from today. */
export const iso = (off: number, hour = 10, minute = 0) => {
  const dt = parseISO(TODAY);
  dt.setDate(dt.getDate() + off);
  dt.setHours(hour, minute, 0, 0);
  return dt.toISOString();
};

export const t = (h: number, m = 0) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

export const float = (min: number, max: number) => min + rng() * (max - min);
export const int = (min: number, max: number) => Math.floor(float(min, max + 1));
export const chance = (p: number) => rng() < p;

export const empId = (index: number) => `EMP-${String(index + 1).padStart(4, '0')}`;

/** Month-day from an offset day, attached to a birth year. */
export const bday = (offsetDays: number, birthYear: number) => `${birthYear}-${d(offsetDays).slice(5)}`;
