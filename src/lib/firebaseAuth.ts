import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  onAuthStateChanged as fbOnAuthStateChanged,
  type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from './firebase';

export { isFirebaseConfigured };

export interface FirebaseUserProfile {
  uid: string;
  email: string;
  role: string;
  employeeId?: string;
  firstName?: string;
  lastName?: string;
}

export async function firebaseSignUp(email: string, password: string, profile: Omit<FirebaseUserProfile, 'uid' | 'email'>): Promise<FirebaseUserProfile> {
  const auth = getFirebaseAuth();
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const uid = cred.user.uid;
  const userProfile: FirebaseUserProfile = { uid, email, ...profile };
  await setDoc(doc(getFirebaseDb(), 'users', uid), {
    email,
    role: profile.role,
    employeeId: profile.employeeId || null,
    firstName: profile.firstName || '',
    lastName: profile.lastName || '',
    createdAt: serverTimestamp(),
  });
  return userProfile;
}

export async function firebaseSignIn(email: string, password: string): Promise<FirebaseUserProfile> {
  const auth = getFirebaseAuth();
  const cred = await signInWithEmailAndPassword(auth, email, password);
  const uid = cred.user.uid;
  const snap = await getDoc(doc(getFirebaseDb(), 'users', uid));
  const data = snap.exists() ? snap.data() : {};
  return {
    uid,
    email: cred.user.email || email,
    role: (data.role as string) || 'employee',
    employeeId: (data.employeeId as string) || undefined,
    firstName: (data.firstName as string) || undefined,
    lastName: (data.lastName as string) || undefined,
  };
}

export async function firebaseSignOut(): Promise<void> {
  if (!isFirebaseConfigured()) return;
  await fbSignOut(getFirebaseAuth());
}

export function onFirebaseAuthChange(cb: (user: User | null) => void): () => void {
  if (!isFirebaseConfigured()) return () => {};
  return fbOnAuthStateChanged(getFirebaseAuth(), cb);
}

export async function getFirebaseUserProfile(uid: string): Promise<FirebaseUserProfile | null> {
  if (!isFirebaseConfigured()) return null;
  const snap = await getDoc(doc(getFirebaseDb(), 'users', uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    uid,
    email: (data.email as string) || '',
    role: (data.role as string) || 'employee',
    employeeId: (data.employeeId as string) || undefined,
    firstName: (data.firstName as string) || undefined,
    lastName: (data.lastName as string) || undefined,
  };
}