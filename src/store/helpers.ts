import type { AppState, AuditEntry, Employee, NotificationItem, Role, UserAccount } from '../types';
import { fullName, uid } from '../lib/utils';

export const STORE_KEY = 'novahr-store-v2';
export const DEMO_PIN = '1982';

function bytesToB64(bytes: Uint8Array) {
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

function b64ToBytes(b64: string) {
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function makeSalt() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToB64(bytes);
}

export async function hashPin(pin: string, salt: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: b64ToBytes(salt), iterations: 60000, hash: 'SHA-256' },
    key,
    256
  );
  return bytesToB64(new Uint8Array(bits));
}

export async function verifyPin(pin: string, hash: string, salt: string) {
  const candidate = await hashPin(pin, salt);
  if (candidate.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) diff |= candidate.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

export function generateOtp() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

export interface ActorInfo {
  actorId: string;
  actorName: string;
  actorRole: string;
  account?: UserAccount;
  employee?: Employee;
}

export function actorOf(state: AppState): ActorInfo {
  const acc = state.accounts.find((a) => a.id === state.session?.accountId);
  if (!acc) return { actorId: 'SYSTEM', actorName: 'System', actorRole: 'system' };
  const emp = state.employees.find((e) => e.id === acc.employeeId);
  return { actorId: acc.employeeId, actorName: emp ? fullName(emp) : 'User', actorRole: acc.role, account: acc, employee: emp };
}

export function makeAudit(
  state: AppState,
  action: AuditEntry['action'],
  entity: string,
  description: string,
  extra: Partial<AuditEntry> = {},
  actor?: ActorInfo
): AuditEntry {
  const a = actor || actorOf(state);
  return {
    id: uid('AUD'),
    timestamp: new Date().toISOString(),
    actorId: a.actorId,
    actorName: a.actorName,
    actorRole: a.actorRole,
    action,
    entity,
    description,
    ip: '203.0.113.42',
    ...extra,
  };
}

export function accountForEmployee(state: AppState, employeeId: string) {
  return state.accounts.find((a) => a.employeeId === employeeId);
}

export function accountsForRoles(state: AppState, roles: Role[]) {
  return state.accounts.filter((a) => a.active && roles.includes(a.role));
}

export function makeNotifications(
  state: AppState,
  accountIds: string[],
  payload: { title: string; message: string; type?: NotificationItem['type']; link?: string }
): NotificationItem[] {
  const now = new Date().toISOString();
  return [...new Set(accountIds)]
    .filter((id) => state.accounts.some((a) => a.id === id && a.active))
    .map((userId) => ({
      id: uid('NTF'),
      userId,
      title: payload.title,
      message: payload.message,
      type: payload.type || 'info',
      read: false,
      createdAt: now,
      link: payload.link,
    }));
}

export function nextId(list: { id: string }[], prefix: string, pad = 3) {
  const nums = list
    .map((x) => Number(x.id.replace(/\D/g, '').slice(-6)))
    .filter((n) => Number.isFinite(n));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${prefix}-${String(next).padStart(pad, '0')}`;
}

export function sameDayISO(isoString: string) {
  const dt = new Date(isoString);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}

export function nowTime() {
  const dt = new Date();
  return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
}
