import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Briefcase, Building2, CalendarCheck2, CheckCircle2, Eye, EyeOff, Fingerprint, KeyRound, LockKeyhole,
  RefreshCw, ShieldCheck, Sparkles, UserRound, Users, Wallet, type LucideIcon,
} from 'lucide-react';
import { useAppStore } from '../store';
import { isFirebaseConfigured } from '../lib/firebase';
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '../lib/permissions';
import type { Role } from '../types';
import { BrandMark } from '../components/layout';
import { Avatar, Badge, Button, Input, toast } from '../components/ui';
import { cn } from '../lib/utils';

type Mode = 'login' | 'mfa' | 'forgot' | 'otp' | 'reset' | 'locked';

const ROLE_ORDER: Role[] = ['hr_admin', 'manager', 'employee', 'payroll_officer', 'recruiter', 'super_admin', 'auditor', 'executive'];
const ROLE_ICONS: Record<Role, LucideIcon> = {
  super_admin: ShieldCheck, hr_admin: Users, manager: Briefcase, employee: UserRound, payroll_officer: Wallet, recruiter: Sparkles, auditor: Fingerprint, executive: Building2,
};

export default function Login() {
  const navigate = useNavigate();
  const accounts = useAppStore((s) => s.accounts);
  const employees = useAppStore((s) => s.employees);
  const departments = useAppStore((s) => s.departments);
  const settings = useAppStore((s) => s.settings);
  const login = useAppStore((s) => s.login);
  const verifyMfa = useAppStore((s) => s.verifyMfa);
  const resendMfa = useAppStore((s) => s.resendMfa);
  const logout = useAppStore((s) => s.logout);
  const forgotPin = useAppStore((s) => s.forgotPin);
  const resendRecoveryOtp = useAppStore((s) => s.resendRecoveryOtp);
  const verifyRecoveryOtp = useAppStore((s) => s.verifyRecoveryOtp);
  const resetPin = useAppStore((s) => s.resetPin);
  const recoveryTickets = useAppStore((s) => s.recoveryTickets);
  const useFirebase = isFirebaseConfigured();

  const [mode, setMode] = useState<Mode>('login');
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [preview, setPreview] = useState('');
  const [otp, setOtp] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [ticketId, setTicketId] = useState('');
  const [activeRole, setActiveRole] = useState<Role | null>(null);
  const [activeAccountId, setActiveAccountId] = useState('');

  useEffect(() => {
    document.title = 'Sign in · NovaHR';
  }, []);

  const startLogin = async (id: string, p: string) => {
    setError('');
    setInfo('');
    if (!id.trim()) {
      setError('Enter your Employee ID or registered email.');
      return;
    }
    if (useFirebase) {
      if (p.length < 6) {
        setError('Enter your password (at least 6 characters).');
        return;
      }
    } else {
      if (!/^\d{4}$/.test(p)) {
        setError('Enter your 4-digit PIN.');
        return;
      }
    }
    setBusy(true);
    const res = await login(id.trim(), p);
    setBusy(false);
    if (res.ok) {
      if (res.stage === 'mfa') {
        setPreview(res.challengePreview || '');
        setOtp('');
        setInfo('');
        setMode('mfa');
      } else {
        navigate('/dashboard');
      }
    } else {
      setError(res.message || 'Sign-in failed. Please try again.');
      setPin('');
    }
  };

  const handleLogin = (e: FormEvent) => {
    e.preventDefault();
    void startLogin(identifier, pin);
  };

  const [pendingRole, setPendingRole] = useState<Role | null>(null);
  useEffect(() => {
    if (busy) setPendingRole(activeRole);
    else setPendingRole(null);
  }, [busy, activeRole]);

  const handleMfa = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(otp)) {
      setError('Enter the 6-digit verification code.');
      return;
    }
    setOtpBusy(true);
    const res = await verifyMfa(otp);
    setOtpBusy(false);
    if (res.ok) navigate('/dashboard');
    else {
      setError(res.message || 'Verification failed.');
      setOtp('');
    }
  };

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!identifier.trim()) {
      setError('Enter your Employee ID or registered email.');
      return;
    }
    setBusy(true);
    const res = await forgotPin(identifier.trim());
    setBusy(false);
    if (res.ok && res.stage === 'recovery_sent') {
      setPreview(res.challengePreview || '');
      setOtp('');
      setInfo(res.message || '');
      setMode('otp');
    } else if (res.stage === 'recovery_locked') {
      const acc = accounts.find((a) => a.loginId.toLowerCase() === identifier.trim().toLowerCase() || a.employeeId.toLowerCase() === identifier.trim().toLowerCase());
      const ticket = useAppStore.getState().recoveryTickets.find((t) => t.accountId === acc?.id && t.status === 'Pending HR Approval') || recoveryTickets[0];
      setTicketId(ticket?.id || '');
      setError(res.message || 'Recovery locked.');
      setMode('locked');
    } else {
      setError(res.message || 'Unable to start recovery.');
    }
  };

  const handleVerifyRecovery = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(otp)) {
      setError('Enter the 6-digit OTP.');
      return;
    }
    setOtpBusy(true);
    const res = await verifyRecoveryOtp(otp);
    setOtpBusy(false);
    if (res.ok) {
      setNewPin('');
      setConfirmPin('');
      setError('');
      setMode('reset');
    } else if (res.stage === 'recovery_locked') {
      const ticket = useAppStore.getState().recoveryTickets[0];
      setTicketId(ticket?.id || '');
      setError(res.message || 'Recovery locked.');
      setMode('locked');
    } else {
      setError(res.message || 'OTP verification failed.');
    }
  };

  const handleResendRecovery = async () => {
    setError('');
    const res = await resendRecoveryOtp();
    if (res.ok && res.challengePreview) {
      setPreview(res.challengePreview);
      setOtp('');
      setInfo('A new OTP has been sent. The previous OTP is now invalid.');
    } else if (res.stage === 'recovery_locked') {
      const ticket = useAppStore.getState().recoveryTickets[0];
      setTicketId(ticket?.id || '');
      setMode('locked');
    } else {
      setError(res.message || 'Could not resend OTP.');
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{4}$/.test(newPin)) {
      setError('New PIN must be exactly 4 digits.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('The two PINs do not match.');
      return;
    }
    setBusy(true);
    const res = await resetPin(newPin);
    setBusy(false);
    if (res.ok) {
      setMode('login');
      setPin('');
      setNewPin('');
      setConfirmPin('');
      setOtp('');
      setPreview('');
      setError('');
      setInfo('PIN reset successful. The old PIN is now invalid. Sign in with your new PIN.');
      toast('PIN reset successful. Sign in with your new PIN.', 'success');
    } else {
      setError(res.message || 'PIN reset failed.');
    }
  };

  const resetFlow = () => {
    setMode('login');
    setError('');
    setInfo('');
    setOtp('');
    setPreview('');
    setNewPin('');
    setConfirmPin('');
  };

  const mfaBusy = pendingRole !== null && activeRole === pendingRole && mode === 'mfa';

  return (
    <div className="min-h-screen bg-[#f7f8fc] lg:grid lg:grid-cols-[1.04fr_0.96fr]">
      {/* Brand panel */}
      <section className="login-grid-bg relative flex flex-col justify-between overflow-hidden px-6 py-7 text-white sm:px-10 lg:sticky lg:top-0 lg:h-screen lg:px-14 lg:py-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandMark size="md" />
            <div>
              <p className="font-display text-xl font-extrabold tracking-tight">NovaHR</p>
              <p className="text-[10px] font-semibold tracking-[0.18em] text-indigo-200/80">PEOPLE OPERATIONS PLATFORM</p>
            </div>
          </div>
          <span className="hidden items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold text-indigo-100 sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> All systems operational
          </span>
        </div>

        <div className="relative my-10 max-w-xl lg:my-0">
          <div className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-brand-500/20 blur-3xl" />
          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold text-indigo-100 backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" /> One home for every people moment
            </span>
            <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl xl:text-[56px]">
              Hire, grow and pay your people — <span className="bg-gradient-to-r from-indigo-300 via-sky-300 to-emerald-300 bg-clip-text text-transparent">without the busywork.</span>
            </h1>
            <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-indigo-100/80">
              From the first interview to the final settlement. NovaHR brings records, leave, attendance, payroll inputs, performance and compliance into one calm, secure workspace.
            </p>

            <div className="mt-8 grid max-w-lg grid-cols-3 gap-3">
              {[
                { value: '15', label: 'modules, one login' },
                { value: '8', label: 'role-based workspaces' },
                { value: '100%', label: 'actions audit-logged' },
              ].map((m) => (
                <div key={m.label} className="rounded-2xl border border-white/10 bg-white/[0.05] p-3.5 backdrop-blur">
                  <p className="font-display text-2xl font-extrabold text-white">{m.value}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-indigo-100/70">{m.label}</p>
                </div>
              ))}
            </div>

            <div className="mt-8 hidden max-w-lg rounded-2xl border border-white/10 bg-white/[0.06] p-4 shadow-2xl backdrop-blur-xl sm:block">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-white">Today at NovaOrbit</p>
                <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">LIVE</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-white/[0.06] p-3">
                  <CalendarCheck2 className="h-4 w-4 text-indigo-300" />
                  <p className="mt-2 text-[11px] text-indigo-100/70">On leave today</p>
                  <p className="font-display text-lg font-bold">3</p>
                </div>
                <div className="rounded-xl bg-white/[0.06] p-3">
                  <Briefcase className="h-4 w-4 text-amber-300" />
                  <p className="mt-2 text-[11px] text-indigo-100/70">Open roles</p>
                  <p className="font-display text-lg font-bold">5</p>
                </div>
                <div className="rounded-xl bg-white/[0.06] p-3">
                  <Users className="h-4 w-4 text-emerald-300" />
                  <p className="mt-2 text-[11px] text-indigo-100/70">Active people</p>
                  <p className="font-display text-lg font-bold">54</p>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-3 rounded-xl border border-white/10 bg-ink-950/30 p-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300"><LockKeyhole className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold">Security you can audit</p>
                  <p className="truncate text-[10px] text-indigo-100/60">PBKDF2-hashed PINs · MFA for admins · 15-min auto-lock</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-indigo-100/60">
          <span>© {new Date().getFullYear()} {settings.companyName}</span>
          <span className="hidden sm:inline">Privacy</span>
          <span className="hidden sm:inline">Security</span>
          <span className="hidden sm:inline">Help</span>
          <span className="ml-auto hidden items-center gap-1.5 lg:inline-flex"><ShieldCheck className="h-3.5 w-3.5 text-emerald-300" /> Built for GDPR, DPDP & SOC 2 readiness</span>
        </div>
      </section>

      {/* Form panel */}
      <section className="flex min-h-screen flex-col justify-center px-5 py-8 sm:px-8 lg:overflow-y-auto lg:px-12 xl:px-20">
        <div className="mx-auto w-full max-w-[470px]">
          <div className="mb-6 lg:hidden">
            <div className="flex items-center gap-2.5">
              <BrandMark />
              <span className="font-display text-lg font-extrabold text-ink-900">NovaHR</span>
            </div>
          </div>

          {mode === 'login' && (
            <>
              <div className="mb-6">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700"><LockKeyhole className="h-3 w-3" /> Secure sign in</span>
                <h2 className="mt-3 font-display text-[28px] font-extrabold tracking-tight text-ink-900">Welcome back</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-500">Sign in with your Employee ID or work email and your 4-digit PIN.</p>
              </div>

              {info && (
                <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-medium leading-relaxed text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {info}
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="login-id" className="field-label">Employee ID or work email</label>
                  <Input id="login-id" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="e.g. EMP-0003 or priya.sharma@novaorbit.in" autoComplete="username" className="h-11" autoFocus />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="login-pin" className="field-label">{useFirebase ? 'Password' : '4-digit PIN'}</label>
                    <button type="button" onClick={() => { setMode('forgot'); setError(''); setInfo(''); }} className="mb-1.5 text-xs font-semibold text-brand-600 hover:text-brand-700 hover:underline">
                      Forgot PIN?
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      id="login-pin"
                      type={showPin ? 'text' : 'password'}
                      inputMode={useFirebase ? 'text' : 'numeric'}
                      maxLength={useFirebase ? undefined : 4}
                      value={pin}
                      onChange={(e) => setPin(useFirebase ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder={useFirebase ? 'Your password' : '••••'}
                      autoComplete="current-password"
                      className="h-11 pr-11 text-base tracking-[0.3em]"
                    />
                    <button type="button" onClick={() => setShowPin((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-700" aria-label={showPin ? 'Hide PIN' : 'Show PIN'}>
                      {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium leading-relaxed text-rose-700">
                    <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" /> <span>{error}</span>
                  </div>
                )}

                <Button type="submit" className="h-11 w-full text-sm" loading={busy} icon={busy ? undefined : ArrowRight}>
                  {busy && !activeRole ? 'Signing in...' : 'Sign in securely'}
                </Button>
              </form>

              <div className="mt-4 flex items-center justify-between rounded-xl border border-ink-200/80 bg-white px-3.5 py-2.5 text-[11px] text-ink-500">
                <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> 5 wrong attempts lock the account for 15 minutes.</span>
              </div>


              <p className="mt-6 text-center text-[11px] text-ink-400">Protected by role-based access, hashed credentials and a complete audit trail.</p>
            </>
          )}

          {mode === 'mfa' && (
            <>
              <button onClick={() => { logout(); setMode('login'); setError(''); setActiveRole(null); setActiveAccountId(''); }} className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-ink-500 hover:text-ink-800">
                <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
              </button>
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><ShieldCheck className="h-6 w-6" /></span>
              <h2 className="mt-4 font-display text-[28px] font-extrabold tracking-tight text-ink-900">Two-step verification</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-500">
                Your admin role requires MFA. Enter the 6-digit code sent to your registered email and mobile. The code is valid for {settings.otpValidityMinutes} minutes.
              </p>

              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900">
                <p className="font-bold">Verification code</p>
                <p className="mt-0.5">Your 6-digit code is:</p>
                <p className="mt-1.5 font-display text-2xl font-extrabold tracking-[0.3em] text-amber-950">{preview}</p>
              </div>

              <form onSubmit={handleMfa} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="mfa-otp" className="field-label">6-digit verification code</label>
                  <Input
                    id="mfa-otp"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    placeholder="••••••"
                    className="h-12 text-center font-display text-xl tracking-[0.45em]"
                  />
                </div>
                {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-700">{error}</div>}
                <Button type="submit" className="h-11 w-full" loading={otpBusy || mfaBusy}>Verify and continue</Button>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      const res = resendMfa();
                      if (res.preview) {
                        setPreview(res.preview);
                        setOtp('');
                        setError('');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 font-semibold text-brand-600 hover:text-brand-700"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Resend code
                  </button>
                  <span className="text-ink-400">3 attempts per code</span>
                </div>
              </form>
            </>
          )}

          {mode === 'forgot' && (
            <>
              <button onClick={resetFlow} className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-ink-500 hover:text-ink-800">
                <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
              </button>
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><KeyRound className="h-6 w-6" /></span>
              <h2 className="mt-4 font-display text-[28px] font-extrabold tracking-tight text-ink-900">Forgot your PIN?</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-500">
                For your security, your PIN is never shown. We will send a 6-digit OTP to your registered email and mobile. After verification you can set a new PIN.
              </p>
              <form onSubmit={handleForgot} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="forgot-id" className="field-label">Employee ID or registered email</label>
                  <Input id="forgot-id" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="e.g. EMP-0003" className="h-11" autoFocus />
                </div>
                {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-700">{error}</div>}
                <Button type="submit" className="h-11 w-full" loading={busy}>Send OTP to registered contact</Button>
              </form>
              <div className="mt-4 rounded-xl border border-ink-200 bg-white px-3.5 py-3 text-[11px] leading-relaxed text-ink-500">
                <p className="font-semibold text-ink-700">How recovery stays safe</p>
                <p className="mt-1">The OTP is valid for {settings.otpValidityMinutes} minutes. You have 3 OTP attempts; after that an HR Admin must approve your recovery request. Every recovery event is logged.</p>
              </div>
            </>
          )}

          {(mode === 'otp' || mode === 'reset') && (
            <>
              <div className="mb-5 flex items-center gap-2 text-[11px] font-semibold text-ink-400">
                <span className="flex items-center gap-1 text-brand-600"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-[10px] text-white">1</span> Verify OTP</span>
                <span className="h-px w-6 bg-ink-200" />
                <span className={cn('flex items-center gap-1', mode === 'reset' ? 'text-brand-600' : '')}><span className={cn('flex h-5 w-5 items-center justify-center rounded-full text-[10px]', mode === 'reset' ? 'bg-brand-600 text-white' : 'bg-ink-200 text-ink-500')}>2</span> New PIN</span>
              </div>

              {mode === 'otp' ? (
                <>
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><KeyRound className="h-6 w-6" /></span>
                  <h2 className="mt-4 font-display text-[28px] font-extrabold tracking-tight text-ink-900">Enter your OTP</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-500">{info || `We sent a 6-digit code for ${identifier.trim()} to your registered email and mobile.`}</p>

                  {preview && (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900">
                      <p className="font-bold">Verification code</p>
                      <p className="mt-0.5">Your OTP is:</p>
                      <p className="mt-1.5 font-display text-2xl font-extrabold tracking-[0.3em] text-amber-950">{preview}</p>
                    </div>
                  )}

                  <form onSubmit={handleVerifyRecovery} className="mt-4 space-y-4">
                    <div>
                      <label htmlFor="recovery-otp" className="field-label">6-digit OTP</label>
                      <Input id="recovery-otp" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoFocus placeholder="••••••" className="h-12 text-center font-display text-xl tracking-[0.45em]" />
                    </div>
                    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium leading-relaxed text-rose-700">{error}</div>}
                    <Button type="submit" className="h-11 w-full" loading={otpBusy}>Verify OTP</Button>
                    <div className="flex items-center justify-between text-xs">
                      <button type="button" onClick={() => void handleResendRecovery()} className="inline-flex items-center gap-1.5 font-semibold text-brand-600 hover:text-brand-700"><RefreshCw className="h-3.5 w-3.5" /> Resend OTP</button>
                      <button type="button" onClick={resetFlow} className="font-semibold text-ink-500 hover:text-ink-800">Use a different ID</button>
                    </div>
                  </form>
                </>
              ) : (
                <>
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"><CheckCircle2 className="h-6 w-6" /></span>
                  <h2 className="mt-4 font-display text-[28px] font-extrabold tracking-tight text-ink-900">Set a new PIN</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-500">OTP verified. Choose a new 4-digit PIN. Once saved, your old PIN stops working immediately.</p>
                  <form onSubmit={handleReset} className="mt-5 space-y-4">
                    <div>
                      <label htmlFor="new-pin" className="field-label">New 4-digit PIN</label>
                      <Input id="new-pin" type="password" inputMode="numeric" maxLength={4} value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="••••" autoFocus className="h-11 text-center text-lg tracking-[0.4em]" />
                    </div>
                    <div>
                      <label htmlFor="confirm-pin" className="field-label">Confirm new PIN</label>
                      <Input id="confirm-pin" type="password" inputMode="numeric" maxLength={4} value={confirmPin} onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="••••" className="h-11 text-center text-lg tracking-[0.4em]" />
                    </div>
                    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-700">{error}</div>}
                    <Button type="submit" className="h-11 w-full" loading={busy}>Save new PIN</Button>
                  </form>
                  <p className="mt-3 text-[11px] leading-relaxed text-ink-400">Avoid easy PINs like 1234 or 0000. Your PIN is stored only as a salted PBKDF2 hash.</p>
                </>
              )}
            </>
          )}

          {mode === 'locked' && (
            <>
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600"><LockKeyhole className="h-6 w-6" /></span>
              <h2 className="mt-4 font-display text-[28px] font-extrabold tracking-tight text-ink-900">Recovery locked</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-500">
                You have used all 3 OTP attempts. To protect your account, an HR Admin must approve the recovery request before another OTP can be sent.
              </p>
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs leading-relaxed text-rose-800">
                <p className="font-bold">What happens next</p>
                <p className="mt-1">An HR Admin reviews the request, verifies your identity and approves it. You will then be able to request a fresh OTP.</p>
                {ticketId && <p className="mt-1.5 font-mono text-[11px]">Request reference: {ticketId}</p>}
              </div>
              <button onClick={resetFlow} className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-ink-500 hover:text-ink-800"><ArrowLeft className="h-3.5 w-3.5" /> Back to sign in</button>
            </>
          )}

          <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-ink-200/70 pt-4 text-[11px] text-ink-400">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Session auto-locks after {settings.sessionTimeoutMinutes} min</span>
            <Badge tone="neutral">v1.0</Badge>
          </div>
        </div>
      </section>
    </div>
  );
}
