import { useState, type FormEvent } from 'react';
import { useAppStore } from '../store';
import { isFirebaseConfigured } from '../lib/firebase';
import { BrandMark } from '../components/layout';
import { Button, Input } from '../components/ui';
import { cn } from '../lib/utils';

export default function Setup() {
  const setupFirstAdmin = useAppStore((s) => s.setupFirstAdmin);
  const settings = useAppStore((s) => s.settings);
  const useFirebase = isFirebaseConfigured();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState(settings.companyName);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const res = await setupFirstAdmin({ firstName, lastName, email, pin, confirmPin, companyName });
    setBusy(false);
    if (!res.ok) {
      setError(res.message || 'Setup failed. Please try again.');
      setPin('');
      setConfirmPin('');
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f8fc] lg:grid lg:grid-cols-[1.04fr_0.96fr]">
      <section className="login-grid-bg relative flex flex-col justify-between overflow-hidden px-6 py-7 text-white sm:px-10 lg:sticky lg:top-0 lg:h-screen lg:px-14 lg:py-10">
        <div className="flex items-center gap-3">
          <BrandMark size="md" />
          <div>
            <p className="font-display text-xl font-extrabold tracking-tight">NovaHR</p>
            <p className="text-[10px] font-semibold tracking-[0.18em] text-indigo-200/80">PEOPLE OPERATIONS PLATFORM</p>
          </div>
        </div>
        <div className="relative my-10 max-w-xl lg:my-0">
          <h1 className="font-display text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">
            Welcome. Let's set up your workspace.
          </h1>
          <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-indigo-100/80">
            Create the first administrator account. You can add your team and configure the rest after signing in.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-indigo-100/60">
          <span>© {new Date().getFullYear()} NovaHR</span>
        </div>
      </section>

      <section className="flex min-h-screen flex-col justify-center px-5 py-8 sm:px-8 lg:overflow-y-auto lg:px-12 xl:px-20">
        <div className="mx-auto w-full max-w-[470px]">
          <div className="mb-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700">First-run setup</span>
            <h2 className="mt-3 font-display text-[28px] font-extrabold tracking-tight text-ink-900">Create your administrator account</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-500">This account will have full access to configure the workspace.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label">First name</label>
                <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Jane" className="h-11" autoFocus />
              </div>
              <div>
                <label className="field-label">Last name</label>
                <Input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Doe" className="h-11" />
              </div>
            </div>
            <div>
              <label className="field-label">Work email</label>
              <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jane@company.com" autoComplete="username" className="h-11" />
            </div>
            <div>
              <label className="field-label">Company name</label>
              <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Your company" className="h-11" />
            </div>
            <div>
              <label className="field-label">{useFirebase ? 'Password (min 6 characters)' : '4-digit PIN'}</label>
              <div className="relative">
                <Input
                  type={showPin ? 'text' : 'password'}
                  inputMode={useFirebase ? 'text' : 'numeric'}
                  maxLength={useFirebase ? undefined : 4}
                  value={pin}
                  onChange={(e) => setPin(useFirebase ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder={useFirebase ? 'At least 6 characters' : '••••'}
                  className="h-11 pr-11 text-base tracking-[0.3em]"
                />
                <button type="button" onClick={() => setShowPin((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-700" aria-label={showPin ? 'Hide' : 'Show'}>
                  {showPin ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
            <div>
              <label className="field-label">{useFirebase ? 'Confirm password' : 'Confirm PIN'}</label>
              <Input
                type={showPin ? 'text' : 'password'}
                inputMode={useFirebase ? 'text' : 'numeric'}
                maxLength={useFirebase ? undefined : 4}
                value={confirmPin}
                onChange={(e) => setConfirmPin(useFirebase ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder={useFirebase ? 'Repeat password' : '••••'}
                className="h-11 text-base tracking-[0.3em]"
              />
            </div>

            {error && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium leading-relaxed text-rose-700">
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" className="h-11 w-full text-sm" loading={busy}>
              {busy ? 'Creating account...' : 'Create administrator account'}
            </Button>
          </form>

          <p className="mt-6 text-center text-[11px] text-ink-400">Your PIN is stored only as a salted PBKDF2 hash. You can add more users after signing in.</p>
        </div>
      </section>
    </div>
  );
}
