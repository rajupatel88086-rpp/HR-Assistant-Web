import type { StateCreator } from 'zustand';
import type { AppStore } from './types';
import type { AuthResult, Employee, RecoveryTicket, Session, UserAccount } from '../types';
import { fullName, uid } from '../lib/utils';
import { isFirebaseConfigured, firebaseSignIn, firebaseSignUp, firebaseSignOut, getFirebaseUserProfile } from '../lib/firebaseAuth';
import {
  STORE_KEY,
  actorOf,
  generateOtp,
  hashPin,
  makeAudit,
  makeSalt,
  verifyPin,
} from './helpers';

export interface AuthSlice {
  setupFirstAdmin: (input: { firstName: string; lastName: string; email: string; pin: string; confirmPin: string; companyName?: string }) => Promise<AuthResult>;
  ensureSecuritySeeded: () => Promise<void>;
  login: (identifier: string, pin: string) => Promise<AuthResult>;
  verifyMfa: (otp: string) => Promise<AuthResult>;
  resendMfa: () => { ok: boolean; preview?: string; message?: string };
  logout: () => void;
  lockSession: (reason?: string) => void;
  unlockSession: (pin: string) => Promise<AuthResult>;
  touchActivity: () => void;
  checkInactivity: () => boolean;
  forgotPin: (identifier: string) => Promise<AuthResult>;
  resendRecoveryOtp: () => Promise<AuthResult>;
  verifyRecoveryOtp: (otp: string) => Promise<AuthResult>;
  resetPin: (newPin: string) => Promise<AuthResult>;
  resolveRecoveryTicket: (ticketId: string, decision: 'Approved' | 'Rejected') => AuthResult;
  resetWorkspaceData: () => void;
  setLanguage: (lang: 'en' | 'hi') => void;
  toggleSidebar: () => void;
  updateAccountPrefs: (accountId: string, prefs: UserAccount['notificationPrefs']) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
}

export const createAuthSlice: StateCreator<AppStore, [], [], AuthSlice> = (set, get) => ({
  setupFirstAdmin: async (input) => {
    const state = get();
    if (state.accounts.length > 0) {
      return { ok: false, message: 'Setup is already complete. Sign in with your account.' };
    }
    const firstName = input.firstName.trim();
    const lastName = input.lastName.trim();
    const email = input.email.trim().toLowerCase();
    if (!firstName || !lastName) return { ok: false, message: 'Enter your first and last name.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, message: 'Enter a valid work email address.' };
    if (isFirebaseConfigured()) {
      if (input.pin.length < 6) return { ok: false, message: 'Password must be at least 6 characters.' };
      if (input.pin !== input.confirmPin) return { ok: false, message: 'The two passwords do not match.' };
    } else {
      if (!/^\d{4}$/.test(input.pin)) return { ok: false, message: 'PIN must be exactly 4 digits.' };
      if (input.pin !== input.confirmPin) return { ok: false, message: 'The two PINs do not match.' };
      if (['1234', '0000', '1111', '1982'].includes(input.pin)) return { ok: false, message: 'This PIN is too easy to guess. Choose a less common 4-digit PIN.' };
    }

    // Firebase path: create a real auth user + profile in Firestore, then mirror locally.
    if (isFirebaseConfigured()) {
      try {
        const profile = await firebaseSignUp(email, input.pin, {
          role: 'super_admin',
          firstName,
          lastName,
        });
        const employeeId = 'EMP-0001';
        const now = Date.now();
        const admin: Employee = {
          id: employeeId,
          firstName,
          lastName,
          email,
          personalEmail: email,
          phone: '',
          gender: 'Other',
          dob: '',
          bloodGroup: '',
          maritalStatus: '',
          nationality: 'Indian',
          status: 'Active',
          departmentId: state.departments[0]?.id || 'DEPT-EXEC',
          designation: 'HR Administrator',
          grade: 'M4',
          locationId: state.locations[0]?.id || 'LOC-BLR',
          legalEntityId: state.legalEntities[0]?.id || 'LE-IN',
          costCenterId: state.departments[0]?.costCenter || 'CC-EXEC',
          managerId: null,
          employmentType: 'Full-time',
          workMode: 'Office',
          shiftId: 'SHIFT-GEN',
          joinDate: new Date(now).toISOString().slice(0, 10),
          ctcAnnual: 0,
          address: '',
          city: state.locations[0]?.city || '',
          state: '',
          pincode: '',
          emergencyName: '',
          emergencyRelation: '',
          emergencyPhone: '',
          bankName: '',
          bankAccount: '',
          bankIfsc: '',
          pan: '',
          uan: '',
          education: [],
          certifications: [],
          skills: [],
          customFields: {},
          avatarHue: 222,
          isManager: true,
        };
        const account: UserAccount = {
          id: profile.uid,
          employeeId,
          role: 'super_admin',
          loginId: email,
          firebaseUid: profile.uid,
          failedAttempts: 0,
          mfaEnabled: false,
          active: true,
          lastLoginAt: new Date(now).toISOString(),
          notificationPrefs: { email: true, push: true, inApp: true, digest: false },
        };
        const session: Session = { accountId: account.id, loginAt: now, lastActivity: now, locked: false };
        set((s) => ({
          employees: [admin],
          accounts: [account],
          session,
          mfaChallenge: null,
          recoveryState: null,
          settings: input.companyName?.trim() ? { ...s.settings, companyName: input.companyName.trim() } : s.settings,
          auditLog: [makeAudit(s, 'create', 'Setup', `First-run setup completed (Firebase). Created the first administrator account for ${firstName} ${lastName} (${email}).`, { entityId: employeeId }), ...s.auditLog],
        }));
        return { ok: true };
      } catch (e: any) {
        return { ok: false, message: e?.message || 'Firebase setup failed.' };
      }
    }

    const now = Date.now();
    const employeeId = 'EMP-0001';
    const admin: Employee = {
      id: employeeId,
      firstName,
      lastName,
      email,
      personalEmail: email,
      phone: '',
      gender: 'Other',
      dob: '',
      bloodGroup: '',
      maritalStatus: '',
      nationality: 'Indian',
      status: 'Active',
      departmentId: state.departments[0]?.id || 'DEPT-EXEC',
      designation: 'HR Administrator',
      grade: 'M4',
      locationId: state.locations[0]?.id || 'LOC-BLR',
      legalEntityId: state.legalEntities[0]?.id || 'LE-IN',
      costCenterId: state.departments[0]?.costCenter || 'CC-EXEC',
      managerId: null,
      employmentType: 'Full-time',
      workMode: 'Office',
      shiftId: 'SHIFT-GEN',
      joinDate: new Date(now).toISOString().slice(0, 10),
      ctcAnnual: 0,
      address: '',
      city: state.locations[0]?.city || '',
      state: '',
      pincode: '',
      emergencyName: '',
      emergencyRelation: '',
      emergencyPhone: '',
      bankName: '',
      bankAccount: '',
      bankIfsc: '',
      pan: '',
      uan: '',
      education: [],
      certifications: [],
      skills: [],
      customFields: {},
      avatarHue: 222,
      isManager: true,
    };
    const salt = makeSalt();
    const pinHash = await hashPin(input.pin, salt);
    const account: UserAccount = {
      id: 'USR-001',
      employeeId,
      role: 'super_admin',
      loginId: email,
      pinHash,
      pinSalt: salt,
      failedAttempts: 0,
      mfaEnabled: false,
      active: true,
      lastLoginAt: new Date(now).toISOString(),
      notificationPrefs: { email: true, push: true, inApp: true, digest: false },
    };
    const session: Session = { accountId: account.id, loginAt: now, lastActivity: now, locked: false };
    set((s) => ({
      employees: [admin],
      accounts: [account],
      session,
      mfaChallenge: null,
      recoveryState: null,
      settings: input.companyName?.trim() ? { ...s.settings, companyName: input.companyName.trim() } : s.settings,
      auditLog: [
        makeAudit(
          s,
          'create',
          'Setup',
          `First-run setup completed. Created the first administrator account for ${firstName} ${lastName} (${email}).`,
          { entityId: employeeId },
          { actorId: employeeId, actorName: `${firstName} ${lastName}`, actorRole: 'super_admin', account, employee: admin }
        ),
        ...s.auditLog,
      ],
    }));
    return { ok: true };
  },

  ensureSecuritySeeded: async () => {
    // No-op: accounts are created with a hashed PIN by setup or by admin reset.
    // Never fall back to a shared demo PIN.
    return;
  },

  login: async (identifier, pin) => {
    if (isFirebaseConfigured()) {
      try {
        const profile = await firebaseSignIn(identifier.trim(), pin);
        const state = get();
        let account = state.accounts.find((a) => a.firebaseUid === profile.uid || a.id === profile.uid);
        if (!account) {
          // Mirror the Firebase user locally so the rest of the app can resolve role/employee.
          account = {
            id: profile.uid,
            employeeId: profile.employeeId || 'EMP-0001',
            role: (profile.role as any) || 'employee',
            loginId: profile.email,
            firebaseUid: profile.uid,
            failedAttempts: 0,
            mfaEnabled: false,
            active: true,
            lastLoginAt: new Date().toISOString(),
            notificationPrefs: { email: true, push: true, inApp: true, digest: false },
          };
          set((s) => ({ accounts: [...s.accounts, account!] }));
        }
        const now = Date.now();
        set((s) => ({
          session: { accountId: account!.id, loginAt: now, lastActivity: now, locked: false },
          mfaChallenge: null,
          accounts: s.accounts.map((a) => (a.id === account!.id ? { ...a, lastLoginAt: new Date(now).toISOString() } : a)),
        }));
        return { ok: true };
      } catch (e: any) {
        return { ok: false, message: e?.message || 'Sign-in failed. Please check your email and password.' };
      }
    }
    await get().ensureSecuritySeeded();
    const state = get();
    const needle = identifier.trim().toLowerCase();
    const account = state.accounts.find((a) => {
      const emp = state.employees.find((e) => e.id === a.employeeId);
      return (
        a.loginId.toLowerCase() === needle ||
        a.employeeId.toLowerCase() === needle ||
        (emp && (emp.email.toLowerCase() === needle || emp.id.toLowerCase() === needle))
      );
    });
    const emp = account ? state.employees.find((e) => e.id === account.employeeId) : undefined;
    const actorInfo = {
      actorId: account?.employeeId || 'ANONYMOUS',
      actorName: emp ? fullName(emp) : 'Unknown user',
      actorRole: account?.role || 'guest',
    };
    if (!account) {
      set((s) => ({
        auditLog: [makeAudit(s, 'login_failed', 'Session', `Failed sign-in attempt for "${identifier.trim()}" — no matching account`, {}, actorInfo), ...s.auditLog],
      }));
      return { ok: false, message: 'Invalid Employee ID or PIN. Please check and try again.' };
    }
    if (!account.active) {
      return { ok: false, message: 'This account is inactive. Please contact your HR Admin.' };
    }

    const now = Date.now();
    if (account.lockedUntil) {
      if (account.lockedUntil > now) {
        const mins = Math.ceil((account.lockedUntil - now) / 60000);
        return { ok: false, message: `Account is locked due to too many incorrect attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.` };
      }
    }
    const freshAccount: UserAccount = {
      ...account,
      failedAttempts: account.lockedUntil && account.lockedUntil <= now ? 0 : account.failedAttempts,
      lockedUntil: account.lockedUntil && account.lockedUntil <= now ? undefined : account.lockedUntil,
    };

    const valid = freshAccount.pinHash && freshAccount.pinSalt ? await verifyPin(pin, freshAccount.pinHash, freshAccount.pinSalt) : false;
    if (!valid) {
      const attempts = freshAccount.failedAttempts + 1;
      const max = state.settings.maxLoginAttempts;
      const lockMinutes = state.settings.lockoutMinutes;
      const shouldLock = attempts >= max;
      const updated: UserAccount = {
        ...freshAccount,
        failedAttempts: attempts,
        lockedUntil: shouldLock ? now + lockMinutes * 60000 : undefined,
      };
      set((s) => ({
        accounts: s.accounts.map((a) => (a.id === updated.id ? updated : a)),
        auditLog: [
          makeAudit(
            s,
            shouldLock ? 'security' : 'login_failed',
            'Session',
            shouldLock
              ? `Account locked for ${lockMinutes} minutes after ${max} failed PIN attempts`
              : `Failed sign-in attempt — incorrect PIN (${attempts}/${max})`,
            {},
            actorInfo
          ),
          ...s.auditLog,
        ],
      }));
      return {
        ok: false,
        message: shouldLock
          ? `Too many incorrect attempts. Your account is locked for ${lockMinutes} minutes.`
          : `Incorrect PIN. ${max - attempts} attempt${max - attempts === 1 ? '' : 's'} remaining before your account is locked.`,
      };
    }

    // Correct PIN
    if (freshAccount.mfaEnabled) {
      const otp = generateOtp();
      const expiresAt = now + state.settings.otpValidityMinutes * 60000;
      set((s) => ({
        accounts: s.accounts.map((a) => (a.id === freshAccount.id ? { ...freshAccount, failedAttempts: 0, lockedUntil: undefined } : a)),
        mfaChallenge: { accountId: freshAccount.id, otp, expiresAt, attempts: 0, purpose: 'login' },
        session: null,
      }));
      return { ok: true, stage: 'mfa', challengePreview: otp, message: 'A 6-digit verification code was sent to your registered email and mobile.' };
    }

    const session: Session = { accountId: freshAccount.id, loginAt: now, lastActivity: now, locked: false };
    set((s) => ({
      accounts: s.accounts.map((a) =>
        a.id === freshAccount.id ? { ...freshAccount, failedAttempts: 0, lockedUntil: undefined, lastLoginAt: new Date(now).toISOString() } : a
      ),
      session,
      mfaChallenge: null,
      recoveryState: null,
      auditLog: [makeAudit(s, 'login', 'Session', 'Signed in with Employee ID / email and PIN', {}, { ...actorInfo, account: freshAccount }), ...s.auditLog],
    }));
    return { ok: true };
  },

  verifyMfa: async (otp) => {
    const state = get();
    const challenge = state.mfaChallenge;
    if (!challenge) return { ok: false, message: 'No verification is in progress. Please sign in again.' };
    if (Date.now() > challenge.expiresAt) {
      set({ mfaChallenge: null });
      return { ok: false, message: 'The verification code has expired. Please sign in again to get a new code.' };
    }
    if (challenge.otp !== otp.trim()) {
      const attempts = challenge.attempts + 1;
      if (attempts >= 3) {
        set({ mfaChallenge: null });
        return { ok: false, message: 'Too many incorrect codes. Please sign in again.' };
      }
      set({ mfaChallenge: { ...challenge, attempts } });
      return { ok: false, message: `Incorrect verification code. ${3 - attempts} attempt${3 - attempts === 1 ? '' : 's'} remaining.` };
    }
    const account = state.accounts.find((a) => a.id === challenge.accountId);
    if (!account) return { ok: false, message: 'Account not found.' };
    const emp = state.employees.find((e) => e.id === account.employeeId);
    const now = Date.now();
    const session: Session = { accountId: account.id, loginAt: now, lastActivity: now, locked: false };
    set((s) => ({
      accounts: s.accounts.map((a) =>
        a.id === account.id ? { ...a, lastLoginAt: new Date(now).toISOString(), failedAttempts: 0, lockedUntil: undefined } : a
      ),
      session,
      mfaChallenge: null,
      recoveryState: null,
      auditLog: [
        makeAudit(s, 'login', 'Session', 'Signed in with MFA verification', {}, {
          actorId: account.employeeId,
          actorName: emp ? fullName(emp) : 'User',
          actorRole: account.role,
          account,
        }),
        ...s.auditLog,
      ],
    }));
    return { ok: true };
  },

  resendMfa: () => {
    const state = get();
    const challenge = state.mfaChallenge;
    if (!challenge) return { ok: false, message: 'No verification is in progress.' };
    const otp = generateOtp();
    set({
      mfaChallenge: { ...challenge, otp, expiresAt: Date.now() + state.settings.otpValidityMinutes * 60000, attempts: 0 },
    });
    return { ok: true, preview: otp };
  },

  logout: () => {
    if (isFirebaseConfigured()) void firebaseSignOut();
    const state = get();
    const audit = state.session
      ? makeAudit(state, 'logout', 'Session', 'Signed out')
      : state.mfaChallenge
        ? makeAudit(state, 'logout', 'Session', 'MFA challenge cancelled before sign-in', {}, { actorId: 'ANONYMOUS', actorName: 'Unknown user', actorRole: 'guest' })
        : null;
    set((s) => ({
      session: null,
      mfaChallenge: null,
      recoveryState: null,
      auditLog: audit ? [audit, ...s.auditLog] : s.auditLog,
    }));
  },

  lockSession: (reason) => {
    const state = get();
    if (!state.session || state.session.locked) return;
    set((s) => ({
      session: s.session ? { ...s.session, locked: true } : null,
      auditLog: reason === 'manual'
        ? s.auditLog
        : [makeAudit(s, 'security', 'Session', 'Session locked after 15 minutes of inactivity'), ...s.auditLog],
    }));
  },

  unlockSession: async (pin) => {
    const state = get();
    if (!state.session) return { ok: false, message: 'No active session.' };
    const account = state.accounts.find((a) => a.id === state.session!.accountId);
    if (!account) return { ok: false, message: 'Account not found.' };
    const now = Date.now();
    if (account.lockedUntil && account.lockedUntil > now) {
      const mins = Math.ceil((account.lockedUntil - now) / 60000);
      return { ok: false, message: `Account is locked. Try again in ${mins} minute${mins === 1 ? '' : 's'}.` };
    }
    const valid = account.pinHash && account.pinSalt ? await verifyPin(pin, account.pinHash, account.pinSalt) : false;
    if (!valid) {
      const attempts = account.failedAttempts + 1;
      const max = state.settings.maxLoginAttempts;
      const shouldLock = attempts >= max;
      set((s) => ({
        accounts: s.accounts.map((a) =>
          a.id === account.id ? { ...a, failedAttempts: attempts, lockedUntil: shouldLock ? now + s.settings.lockoutMinutes * 60000 : undefined } : a
        ),
        session: shouldLock ? null : s.session,
        auditLog: [
          makeAudit(s, shouldLock ? 'security' : 'login_failed', 'Session', shouldLock ? `Account locked after ${max} failed PIN attempts on lock screen` : `Incorrect PIN on lock screen (${attempts}/${max})`),
          ...s.auditLog,
        ],
      }));
      return {
        ok: false,
        message: shouldLock ? 'Too many incorrect attempts. Account locked. Please sign in again after 15 minutes.' : `Incorrect PIN. ${max - attempts} attempt${max - attempts === 1 ? '' : 's'} remaining.`,
      };
    }
    set((s) => ({
      accounts: s.accounts.map((a) => (a.id === account.id ? { ...a, failedAttempts: 0, lockedUntil: undefined } : a)),
      session: s.session ? { ...s.session, locked: false, lastActivity: now } : null,
      auditLog: [makeAudit(s, 'login', 'Session', 'Session unlocked with PIN'), ...s.auditLog],
    }));
    return { ok: true };
  },

  touchActivity: () => {
    const state = get();
    if (!state.session || state.session.locked) return;
    if (Date.now() - state.session.lastActivity > 20000) {
      set({ session: { ...state.session, lastActivity: Date.now() } });
    }
  },

  checkInactivity: () => {
    const state = get();
    if (!state.session || state.session.locked) return false;
    const limit = state.settings.sessionTimeoutMinutes * 60000;
    if (Date.now() - state.session.lastActivity > limit) {
      get().lockSession('inactivity');
      return true;
    }
    return false;
  },

  forgotPin: async (identifier) => {
    await get().ensureSecuritySeeded();
    const state = get();
    const needle = identifier.trim().toLowerCase();
    const account = state.accounts.find((a) => {
      const emp = state.employees.find((e) => e.id === a.employeeId);
      return a.loginId.toLowerCase() === needle || a.employeeId.toLowerCase() === needle || (emp && emp.email.toLowerCase() === needle);
    });
    if (!account || !account.active) return { ok: false, message: 'No active account found with this Employee ID or email.' };
    if (account.recoveryLocked) {
      return { ok: false, stage: 'recovery_locked', message: 'PIN recovery is locked. HR Admin approval is required before you can request another OTP.' };
    }
    const otp = generateOtp();
    const expiresAt = Date.now() + state.settings.otpValidityMinutes * 60000;
    set((s) => ({
      recoveryState: { accountId: account.id, purpose: 'forgot_pin', verified: false, attemptsLeft: 3, expiresAt },
      recoveryOtp: otp,
      auditLog: [makeAudit(s, 'security', 'Credential', `PIN recovery OTP sent to the registered contact for ${account.employeeId}`, { entityId: account.id }, { actorId: account.employeeId, actorName: 'Recovery flow', actorRole: 'guest' }), ...s.auditLog],
    }));
    return { ok: true, stage: 'recovery_sent', challengePreview: otp, message: 'A 6-digit OTP has been sent to your registered email and mobile. It is valid for 5 minutes.' };
  },

  resendRecoveryOtp: async () => {
    const state = get();
    const rs = state.recoveryState;
    if (!rs) return { ok: false, message: 'Start the Forgot PIN flow again.' };
    if (rs.attemptsLeft <= 0) return { ok: false, stage: 'recovery_locked', message: 'No OTP attempts left. HR Admin approval is required.' };
    const otp = generateOtp();
    const expiresAt = Date.now() + state.settings.otpValidityMinutes * 60000;
    set((s) => ({
      recoveryState: { ...rs, expiresAt, verified: false },
      recoveryOtp: otp,
      auditLog: [makeAudit(s, 'security', 'Credential', 'PIN recovery OTP re-sent', {}, { actorId: 'ANONYMOUS', actorName: 'Recovery flow', actorRole: 'guest' }), ...s.auditLog],
    }));
    return { ok: true, stage: 'recovery_sent', challengePreview: otp, message: 'A new 6-digit OTP has been sent. The previous OTP is now invalid.' };
  },

  verifyRecoveryOtp: async (otp) => {
    const state = get();
    const rs = state.recoveryState;
    if (!rs) return { ok: false, message: 'Start the Forgot PIN flow again.' };
    const now = Date.now();
    if (now > rs.expiresAt) {
      set({ recoveryState: null, recoveryOtp: null });
      return { ok: false, message: 'This OTP has expired. Please request a new OTP.' };
    }
    const expected = (state as unknown as { recoveryOtp?: string | null }).recoveryOtp;
    if (!expected || expected !== otp.trim()) {
      const attemptsLeft = rs.attemptsLeft - 1;
      if (attemptsLeft <= 0) {
        const account = state.accounts.find((a) => a.id === rs.accountId);
        if (!account) return { ok: false, message: 'Account not found.' };
        const ticket: RecoveryTicket = { id: uid('REC'), accountId: account.id, status: 'Pending HR Approval', createdAt: now };
        set((s) => ({
          recoveryTickets: [ticket, ...s.recoveryTickets],
          accounts: s.accounts.map((a) => (a.id === account.id ? { ...a, recoveryLocked: true, recoveryTicketId: ticket.id } : a)),
          recoveryState: null,
          recoveryOtp: null,
          auditLog: [makeAudit(s, 'security', 'Credential', 'PIN recovery locked after 3 failed OTP attempts. HR Admin approval requested.', { entityId: account.id }), ...s.auditLog],
        }));
        return { ok: false, stage: 'recovery_locked', message: 'You have used all 3 OTP attempts. Your recovery request has been sent to the HR Admin for approval.' };
      }
      set({ recoveryState: { ...rs, attemptsLeft } });
      return { ok: false, message: `Incorrect OTP. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} remaining.` };
    }
    set({ recoveryState: { ...rs, verified: true } });
    return { ok: true, message: 'OTP verified. You can now set a new PIN.' };
  },

  resetPin: async (newPin) => {
    const state = get();
    const rs = state.recoveryState;
    if (!rs || !rs.verified) return { ok: false, message: 'Verify the OTP before setting a new PIN.' };
    if (!/^\d{4}$/.test(newPin)) return { ok: false, message: 'PIN must be exactly 4 digits.' };
    if (['1234', '0000', '1111'].includes(newPin)) return { ok: false, message: 'This PIN is too easy to guess. Choose a less common 4-digit PIN.' };
    const account = state.accounts.find((a) => a.id === rs.accountId);
    if (!account) return { ok: false, message: 'Account not found.' };
    const salt = makeSalt();
    const pinHash = await hashPin(newPin, salt);
    set((s) => ({
      accounts: s.accounts.map((a) =>
        a.id === account.id
          ? { ...a, pinHash, pinSalt: salt, failedAttempts: 0, lockedUntil: undefined, recoveryLocked: false, recoveryTicketId: undefined }
          : a
      ),
      recoveryState: null,
      recoveryOtp: null,
      auditLog: [makeAudit(s, 'security', 'Credential', 'PIN reset completed via OTP verification. Previous PIN invalidated.', { entityId: account.id }, { actorId: account.employeeId, actorName: 'Recovery flow', actorRole: 'guest' }), ...s.auditLog],
    }));
    return { ok: true, message: 'Your PIN has been reset. Sign in with your new PIN.' };
  },

  resolveRecoveryTicket: (ticketId, decision) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'Only an HR Admin or Super Admin can approve PIN recoveries.' };
    const ticket = state.recoveryTickets.find((t) => t.id === ticketId);
    if (!ticket) return { ok: false, message: 'Recovery request not found.' };
    set((s) => ({
      recoveryTickets: s.recoveryTickets.map((t) => (t.id === ticketId ? { ...t, status: decision, resolvedBy: actor.actorName, resolvedAt: Date.now() } : t)),
      accounts: s.accounts.map((a) => (a.id === ticket.accountId && decision === 'Approved' ? { ...a, recoveryLocked: false, recoveryTicketId: undefined } : a)),
      auditLog: [makeAudit(s, 'security', 'RecoveryRequest', `PIN recovery request ${ticketId} ${decision.toLowerCase()} by ${actor.actorName}`, { entityId: ticketId }), ...s.auditLog],
    }));
    return { ok: true, message: `Recovery request ${decision.toLowerCase()}.` };
  },

  resetWorkspaceData: () => {
    try {
      localStorage.removeItem(STORE_KEY);
    } catch {
      // ignore storage errors
    }
    window.location.hash = '#/login';
    window.location.reload();
  },

  setLanguage: (lang) => set({ language: lang }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),

  updateAccountPrefs: (accountId, prefs) => {
    const state = get();
    const actor = actorOf(state);
    set((s) => ({
      accounts: s.accounts.map((a) => (a.id === accountId ? { ...a, notificationPrefs: prefs } : a)),
      auditLog: [makeAudit(s, 'update', 'NotificationPreferences', `${actor.actorName} updated notification preferences`, { entityId: accountId }), ...s.auditLog],
    }));
  },

  markNotificationRead: (id) => {
    set((s) => ({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) }));
  },

  markAllNotificationsRead: () => {
    const state = get();
    const userId = state.session?.accountId;
    if (!userId) return;
    set((s) => ({ notifications: s.notifications.map((n) => (n.userId === userId ? { ...n, read: true } : n)) }));
  },
});
