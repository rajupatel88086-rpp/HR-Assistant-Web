import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { getFirebaseDb, isFirebaseConfigured } from './firebase';
import { useAppStore } from '../store';

const DOC_PATH = ['workspaces', 'main'] as const;
const LOCAL_ONLY_KEYS = new Set(['session', 'mfaChallenge', 'recoveryState']);

function workspaceDoc() {
  const [col, id] = DOC_PATH;
  return doc(getFirebaseDb(), col, id);
}

function serialize(state: unknown): string {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(state as Record<string, unknown>)) {
    if (typeof value === 'function') continue;
    if (LOCAL_ONLY_KEYS.has(key)) continue;
    out[key] = value;
  }
  return JSON.stringify(out);
}

let started = false;
let suppress = false;
let lastRemote = '';
let lastPushed = '';
let saveTimer: number | null = null;
let cleanups: (() => void)[] = [];

async function writeRemote(payload: string) {
  if (!isFirebaseConfigured()) return;
  lastPushed = payload;
  try {
    await setDoc(workspaceDoc(), { state: payload, updatedAt: serverTimestamp() }, { merge: true });
  } catch (e) {
    console.error('Firestore save failed:', e);
  }
}

function applyRemote(raw: string) {
  if (typeof raw !== 'string' || raw === lastRemote || raw === lastPushed) return;
  lastRemote = raw;
  try {
    const parsed = JSON.parse(raw);
    suppress = true;
    useAppStore.setState(parsed);
  } catch (e) {
    console.error('Firestore state parse failed:', e);
  } finally {
    suppress = false;
  }
}

async function initialLoad() {
  try {
    const snap = await getDoc(workspaceDoc());
    if (snap.exists()) {
      const raw = snap.data()?.state;
      if (typeof raw === 'string') applyRemote(raw);
    } else {
      await writeRemote(serialize(useAppStore.getState()));
    }
  } catch (e) {
    console.error('Firestore load failed:', e);
  }
}

export function startWorkspaceSync(): () => void {
  if (!isFirebaseConfigured() || started) return () => {};
  started = true;

  void initialLoad();

  const unsubStore = useAppStore.subscribe((state) => {
    if (suppress) return;
    const payload = serialize(state);
    if (payload === lastPushed || payload === lastRemote) return;
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      void writeRemote(serialize(useAppStore.getState()));
    }, 700);
  });

  const unsubDb = onSnapshot(workspaceDoc(), (snap) => {
    const raw = snap.data()?.state;
    if (typeof raw === 'string') applyRemote(raw);
  });

  cleanups = [unsubStore, unsubDb];
  return () => {
    cleanups.forEach((fn) => fn());
    cleanups = [];
    if (saveTimer) window.clearTimeout(saveTimer);
    started = false;
  };
}