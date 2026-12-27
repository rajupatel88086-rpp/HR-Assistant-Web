import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

let counter = 0;
export function uid(prefix = 'id') {
  counter = (counter + 1) % 100000;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function toISO(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO() {
  return toISO(new Date());
}

export function parseISO(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(iso: string, days: number) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

export function addMonths(iso: string, months: number) {
  const d = parseISO(iso);
  d.setMonth(d.getMonth() + months);
  return toISO(d);
}

export function diffDays(a: string, b: string) {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86400000);
}

export function startOfWeek(iso: string) {
  const d = parseISO(iso);
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  return toISO(d);
}

export function startOfMonth(iso: string) {
  return iso.slice(0, 8) + '01';
}

export function endOfMonth(iso: string) {
  const d = parseISO(iso);
  return toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

export function monthKey(iso: string) {
  return iso.slice(0, 7);
}

export function monthLabel(key: string, short = false) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-IN', { month: short ? 'short' : 'long', year: 'numeric' });
}

export function prevMonthKey(iso: string, offset = -1) {
  const d = parseISO(iso);
  d.setDate(1);
  d.setMonth(d.getMonth() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function fmtDate(iso?: string | null, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' }) {
  if (!iso) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return parseISO(iso).toLocaleDateString('en-IN', opts);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', opts);
}

export function fmtDateShort(iso?: string | null) {
  return fmtDate(iso, { day: '2-digit', month: 'short' });
}

export function fmtDateTime(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function fmtTime(t?: string | null) {
  if (!t) return '—';
  const [h, m] = t.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:${pad(m || 0)} ${suffix}`;
}

export function timeAgo(iso: string) {
  const ms = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return fmtDate(iso);
}

export function inr(amount: number, compact = false, currencyCode = 'INR') {
  if (!Number.isFinite(amount)) return '—';
  if (compact && Math.abs(amount) >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (compact && Math.abs(amount) >= 100000) return `₹${(amount / 100000).toFixed(2)} L`;
  if (compact && Math.abs(amount) >= 1000) return `₹${(amount / 1000).toFixed(1)}k`;
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: currencyCode, maximumFractionDigits: 0 }).format(amount);
}

export function num(n: number) {
  return new Intl.NumberFormat('en-IN').format(n);
}

export function initials(first: string, last = '') {
  return `${first?.[0] || ''}${last?.[0] || ''}`.toUpperCase();
}

export function fullName(p: { firstName: string; lastName: string }) {
  return `${p.firstName} ${p.lastName}`;
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

export function pct(part: number, total: number) {
  if (!total) return 0;
  return Math.round((part / total) * 1000) / 10;
}

export function hoursBetween(punchIn: string | null, punchOut: string | null) {
  if (!punchIn || !punchOut) return 0;
  const [h1, m1] = punchIn.split(':').map(Number);
  const [h2, m2] = punchOut.split(':').map(Number);
  let mins = h2 * 60 + m2 - (h1 * 60 + m1);
  if (mins < 0) mins += 24 * 60;
  return Math.round((mins / 60) * 100) / 100;
}

export function minutesBetween(start: string, end: string) {
  const [h1, m1] = start.split(':').map(Number);
  const [h2, m2] = end.split(':').map(Number);
  let mins = h2 * 60 + m2 - (h1 * 60 + m1);
  if (mins < 0) mins += 24 * 60;
  return mins;
}

export function fmtMins(mins: number) {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

export function workingDaysBetween(start: string, end: string, holidayDates: string[] = []) {
  let count = 0;
  let cur = start;
  let guard = 0;
  while (cur <= end && guard < 400) {
    const day = parseISO(cur).getDay();
    if (day !== 0 && day !== 6 && !holidayDates.includes(cur)) count++;
    cur = addDays(cur, 1);
    guard++;
  }
  return count;
}

export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return aStart <= bEnd && bStart <= aEnd;
}

export function sortedBy<T>(arr: T[], key: (item: T) => string | number, dir: 'asc' | 'desc' = 'asc') {
  return [...arr].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (ka === kb) return 0;
    const res = ka > kb ? 1 : -1;
    return dir === 'asc' ? res : -res;
  });
}

export function groupBy<T>(arr: T[], key: (item: T) => string) {
  return arr.reduce<Record<string, T[]>>((acc, item) => {
    const k = key(item);
    (acc[k] ||= []).push(item);
    return acc;
  }, {});
}

export function sum(arr: number[]) {
  return arr.reduce((a, b) => a + b, 0);
}

export function age(dob: string) {
  const d = parseISO(dob);
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) a--;
  return a;
}

export function tenureYears(joinDate: string, endDate?: string) {
  const start = parseISO(joinDate);
  const end = endDate ? parseISO(endDate) : new Date();
  return Math.max(0, (end.getTime() - start.getTime()) / (365.25 * 24 * 3600 * 1000));
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function randomFrom<T>(arr: T[], seed = Math.random()) {
  return arr[Math.floor(seed * arr.length) % arr.length];
}

export function mulberry32(seed: number) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function maskAccount(acc: string) {
  if (!acc) return '••••';
  return `•••• •••• ${acc.slice(-4)}`;
}

export function makeTime(h: number, m = 0) {
  return `${pad(h)}:${pad(m)}`;
}

export function weekLabel(iso: string) {
  return `Week of ${fmtDate(startOfWeek(iso), { day: '2-digit', month: 'short' })}`;
}

export function weekdayShort(iso: string) {
  return parseISO(iso).toLocaleDateString('en-IN', { weekday: 'short' });
}

export function dateTimeLocalValue(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
