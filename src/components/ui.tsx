import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, Loader2, Search, X, XCircle, type LucideIcon } from 'lucide-react';
import { cn, clamp, initials } from '../lib/utils';

/* ---------------------------------- Button --------------------------------- */
type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'soft' | 'dark';
type ButtonSize = 'xs' | 'sm' | 'md' | 'icon' | 'icon-sm';

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-brand-600 text-white shadow-sm shadow-brand-600/25 hover:bg-brand-700 active:bg-brand-800 focus-visible:ring-brand-300',
  secondary: 'border border-ink-200 bg-white text-ink-800 shadow-sm hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-ink-300',
  outline: 'border border-brand-200 bg-white text-brand-700 hover:bg-brand-50 focus-visible:ring-brand-200',
  ghost: 'text-ink-600 hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-ink-200',
  danger: 'bg-rose-600 text-white shadow-sm shadow-rose-600/20 hover:bg-rose-700 focus-visible:ring-rose-300',
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100 focus-visible:ring-brand-200',
  dark: 'bg-ink-900 text-white hover:bg-ink-800 focus-visible:ring-ink-400',
};
const buttonSizes: Record<ButtonSize, string> = {
  xs: 'h-7 gap-1.5 rounded-lg px-2.5 text-[11px]',
  sm: 'h-8 gap-1.5 rounded-lg px-3 text-xs',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  icon: 'h-10 w-10 rounded-xl',
  'icon-sm': 'h-8 w-8 rounded-lg',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: LucideIcon;
}

export function Button({ variant = 'primary', size = 'md', loading, icon: Icon, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-semibold transition-all duration-150 outline-none focus-visible:ring-4 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.985]',
        buttonVariants[variant], buttonSizes[size], className
      )}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className={size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5'} /> : null}
      {children}
    </button>
  );
}

/* ---------------------------------- Badge ---------------------------------- */
export type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'purple' | 'pink' | 'dark';
const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-ink-100 text-ink-600 ring-ink-200/80',
  brand: 'bg-brand-50 text-brand-700 ring-brand-200',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-700 ring-amber-200',
  danger: 'bg-rose-50 text-rose-700 ring-rose-200',
  info: 'bg-sky-50 text-sky-700 ring-sky-200',
  purple: 'bg-violet-50 text-violet-700 ring-violet-200',
  pink: 'bg-pink-50 text-pink-700 ring-pink-200',
  dark: 'bg-ink-900 text-white ring-ink-900',
};

export function Badge({ children, tone = 'neutral', dot = false, className }: { children: ReactNode; tone?: BadgeTone; dot?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset', badgeTones[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />}
      {children}
    </span>
  );
}

export function statusTone(status: string): BadgeTone {
  const s = (status || '').toLowerCase();
  if (/(approved|active|completed|paid|locked|success|resolved|hired|accepted|on track|present|enrolled|rehired|verified|yes|strong yes|regularized|connected|open$)/.test(s) && !s.includes('pending')) return 'success';
  if (/(pending|due soon|probation|draft request|screening|on hold|in progress|in review|assigned|upcoming|sent|initiated|pre-boarding|scheduled|calibration|submitted|medium|yes$)/.test(s)) {
    if (s === 'open') return 'info';
    return 'warning';
  }
  if (/(rejected|cancelled|terminated|overdue|declined|expired|absent|failed|locked out|high|urgent|critical|no show)/.test(s)) return 'danger';
  if (/(offer|interview|notice period|remote|info|new|interviewing|investigating|under review)/.test(s)) return 'info';
  if (/(on leave|waived|withdrawn|inactive|low)/.test(s)) return 'neutral';
  return 'neutral';
}

/* ---------------------------------- Avatar --------------------------------- */
const avatarSizes = { xs: 'h-7 w-7 text-[10px]', sm: 'h-8 w-8 text-[11px]', md: 'h-10 w-10 text-xs', lg: 'h-14 w-14 text-lg' };

export function Avatar({
  employee,
  name,
  size = 'md',
  className,
}: {
  employee?: { firstName: string; lastName: string; avatarHue: number } | null;
  name?: string;
  size?: keyof typeof avatarSizes;
  className?: string;
}) {
  const hue = employee?.avatarHue ?? (name ? [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360 : 230);
  const text = employee ? initials(employee.firstName, employee.lastName) : initials((name || '?').split(' ')[0] || '?', (name || '').split(' ')[1] || '');
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-bold ring-1 ring-inset', avatarSizes[size], className)}
      style={{ backgroundColor: `hsl(${hue} 72% 93%)`, color: `hsl(${hue} 58% 34%)`, borderColor: `hsl(${hue} 60% 85%)` }}
    >
      {text}
    </span>
  );
}

/* ---------------------------------- Card ----------------------------------- */
export function Card({ children, className, ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('card', className)} {...rest}>
      {children}
    </div>
  );
}

/* ------------------------------- Page header ------------------------------- */
export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: string; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-600">{eyebrow}</p>}
        <h1 className="font-display text-[26px] font-bold leading-tight text-ink-900 sm:text-[30px]">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-ink-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ title, subtitle, action, className }: { title: string; subtitle?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-4 flex items-start justify-between gap-3', className)}>
      <div>
        <h2 className="font-display text-base font-bold text-ink-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/* -------------------------------- Stat card -------------------------------- */
const statTones: Record<string, string> = {
  brand: 'bg-brand-50 text-brand-600',
  success: 'bg-emerald-50 text-emerald-600',
  warning: 'bg-amber-50 text-amber-600',
  danger: 'bg-rose-50 text-rose-600',
  info: 'bg-sky-50 text-sky-600',
  purple: 'bg-violet-50 text-violet-600',
  pink: 'bg-pink-50 text-pink-600',
  dark: 'bg-ink-900 text-white',
};

export function StatCard({
  label, value, icon: Icon, hint, tone = 'brand', trend, onClick, className, loading,
}: {
  label: string; value: ReactNode; icon?: LucideIcon; hint?: ReactNode; tone?: keyof typeof statTones | string; trend?: { value: string; positive?: boolean };
  onClick?: () => void; className?: string; loading?: boolean;
}) {
  return (
    <div
      onClick={onClick}
      className={cn('card group relative overflow-hidden p-5 transition-all duration-200', onClick && 'cursor-pointer hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-18px_rgba(15,23,42,0.25)]', className)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-500">{label}</p>
          <div className="mt-2 font-display text-[26px] font-bold leading-none text-ink-900">{loading ? <span className="inline-block h-7 w-20 animate-pulse rounded-lg bg-ink-100" /> : value}</div>
        </div>
        {Icon && (
          <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', statTones[tone] || statTones.brand)}>
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}
      </div>
      {(hint || trend) && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-500">
          {trend && (
            <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold', trend.positive === false ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600')}>
              {trend.value}
            </span>
          )}
          {hint && <span className="leading-snug">{hint}</span>}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------- Modal ---------------------------------- */
const modalSizes = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl', full: 'sm:max-w-6xl' };

export function Modal({
  open, onClose, title, description, children, footer, size = 'lg', bodyClassName,
}: {
  open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children: ReactNode; footer?: ReactNode; size?: keyof typeof modalSizes; bodyClassName?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-5" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-ink-950/50 backdrop-blur-[3px]" onClick={onClose} />
      <div className={cn('relative z-10 flex max-h-[93vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-[var(--shadow-pop)] animate-scale-in sm:rounded-2xl', modalSizes[size])}>
        <div className="flex items-start justify-between gap-4 border-b border-ink-100 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-ink-900">{title}</h2>
            {description && <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{description}</p>}
          </div>
          <button onClick={onClose} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-400 transition hover:bg-ink-100 hover:text-ink-700" aria-label="Close dialog">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className={cn('flex-1 overflow-y-auto px-5 py-5 sm:px-6', bodyClassName)}>{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ink-100 bg-ink-50/50 px-5 py-3.5 sm:px-6">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/* ---------------------------------- Drawer --------------------------------- */
const drawerSizes = { md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' };

export function Drawer({
  open, onClose, title, subtitle, children, footer, size = 'lg',
}: {
  open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; size?: keyof typeof drawerSizes;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[85]" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-ink-950/45 backdrop-blur-[2px]" onClick={onClose} />
      <aside className={cn('absolute inset-y-0 right-0 flex w-full flex-col bg-white shadow-[-24px_0_64px_-20px_rgba(15,23,42,0.35)] animate-slide-in', drawerSizes[size])}>
        <div className="flex items-start justify-between gap-4 border-b border-ink-100 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-ink-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-ink-500">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-400 transition hover:bg-ink-100 hover:text-ink-700" aria-label="Close panel">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ink-100 bg-ink-50/60 px-5 py-3.5 sm:px-6">{footer}</div>}
      </aside>
    </div>,
    document.body
  );
}

/* ----------------------------------- Tabs ---------------------------------- */
export function Tabs({ tabs, active, onChange, className }: { tabs: { id: string; label: string; count?: number }[]; active: string; onChange: (id: string) => void; className?: string }) {
  return (
    <div className={cn('no-scrollbar flex gap-1 overflow-x-auto border-b border-ink-200/80', className)}>
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            className={cn(
              'relative inline-flex shrink-0 items-center gap-1.5 px-3.5 pb-2.5 pt-2 text-sm font-semibold transition-colors',
              isActive ? 'text-brand-700' : 'text-ink-500 hover:text-ink-800'
            )}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-bold', isActive ? 'bg-brand-100 text-brand-700' : 'bg-ink-100 text-ink-500')}>{tab.count}</span>
            )}
            {isActive && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand-600" />}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------------- Inputs --------------------------------- */
export function Field({ label, hint, error, required, children, className }: { label?: ReactNode; hint?: ReactNode; error?: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      {label && (
        <label className="field-label">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      {children}
      {hint && !error && <p className="mt-1.5 text-[11px] leading-relaxed text-ink-400">{hint}</p>}
      {error && <p className="mt-1.5 text-[11px] font-medium text-rose-600">{error}</p>}
    </div>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn('input-base', className)} {...rest} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn('input-base min-h-[92px] resize-y', className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn('input-base appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 fill=%27none%27 stroke=%27%236b7485%27 stroke-width=%271.8%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27m4 6 4 4 4-4%27/%3E%3C/svg%3E")] bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-9', className)} {...rest}>
      {children}
    </select>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; description?: string; disabled?: boolean }) {
  return (
    <label className={cn('flex items-start gap-3', disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer')}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn('relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-brand-600' : 'bg-ink-300')}
      >
        <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200', checked ? 'translate-x-[18px]' : 'translate-x-0.5')} />
      </button>
      {(label || description) && (
        <span className="min-w-0">
          {label && <span className="block text-sm font-medium text-ink-800">{label}</span>}
          {description && <span className="mt-0.5 block text-xs leading-relaxed text-ink-500">{description}</span>}
        </span>
      )}
    </label>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search...', className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="input-base h-10 pl-9" />
      {value && (
        <button onClick={() => onChange('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-700" aria-label="Clear search">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

/* ------------------------------- Progress bar ------------------------------ */
export function ProgressBar({ value, color, tone, className, size = 'md' }: { value: number; color?: string; tone?: 'brand' | 'success' | 'warning' | 'danger'; className?: string; size?: 'sm' | 'md' }) {
  const p = clamp(value, 0, 100);
  const toneColor = tone === 'brand' ? '#4f46e5' : tone === 'success' ? '#10b981' : tone === 'warning' ? '#f59e0b' : tone === 'danger' ? '#ef4444' : undefined;
  return (
    <div className={cn('w-full overflow-hidden rounded-full bg-ink-100', size === 'sm' ? 'h-1.5' : 'h-2', className)}>
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${p}%`, background: color || toneColor || (p >= 100 ? '#10b981' : p >= 60 ? '#4f46e5' : p >= 35 ? '#f59e0b' : '#ef4444') }} />
    </div>
  );
}

/* ------------------------------- Empty state ------------------------------- */
export function EmptyState({ icon: Icon = Info, title, description, action, className }: { icon?: LucideIcon; title: string; description?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-100 text-ink-400">
        <Icon className="h-4 w-4" />
      </span>
      <p className="font-display text-sm font-bold text-ink-800">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function TableEmpty({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10 text-center text-sm text-ink-500">
        {children}
      </td>
    </tr>
  );
}

/* ---------------------------------- Toast ---------------------------------- */
type ToastTone = 'success' | 'error' | 'info' | 'warning';
interface ToastItem { id: number; message: string; tone: ToastTone }

export function toast(message: string, tone: ToastTone = 'success') {
  window.dispatchEvent(new CustomEvent('nova-toast', { detail: { message, tone } }));
}

const toastStyle: Record<ToastTone, { icon: LucideIcon; ring: string; iconBg: string }> = {
  success: { icon: CheckCircle2, ring: 'ring-emerald-200', iconBg: 'bg-emerald-50 text-emerald-600' },
  error: { icon: XCircle, ring: 'ring-rose-200', iconBg: 'bg-rose-50 text-rose-600' },
  info: { icon: Info, ring: 'ring-sky-200', iconBg: 'bg-sky-50 text-sky-600' },
  warning: { icon: AlertTriangle, ring: 'ring-amber-200', iconBg: 'bg-amber-50 text-amber-600' },
};

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ message: string; tone?: ToastTone }>).detail;
      const id = Date.now() + Math.random();
      setItems((prev) => [...prev.slice(-3), { id, message: detail.message, tone: detail.tone || 'success' }]);
      window.setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 4800);
    };
    window.addEventListener('nova-toast', handler);
    return () => window.removeEventListener('nova-toast', handler);
  }, []);
  return createPortal(
    <div className="pointer-events-none fixed bottom-4 right-4 z-[150] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 sm:bottom-5 sm:right-5">
      {items.map((item) => {
        const s = toastStyle[item.tone];
        const Icon = s.icon;
        return (
          <div key={item.id} className={cn('pointer-events-auto flex items-start gap-3 rounded-xl bg-white px-4 py-3 shadow-[var(--shadow-pop)] ring-1 animate-slide-in', s.ring)}>
            <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', s.iconBg)}>
              <Icon className="h-4 w-4" />
            </span>
            <p className="flex-1 text-[13px] font-medium leading-relaxed text-ink-800">{item.message}</p>
            <button onClick={() => setItems((prev) => prev.filter((t) => t.id !== item.id))} className="rounded-md p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-700" aria-label="Dismiss notification">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>,
    document.body
  );
}

/* ---------------------------------- Misc ----------------------------------- */
export function InfoBanner({ tone = 'info', icon: Icon = Info, title, children, action, className }: { tone?: 'info' | 'warning' | 'success' | 'danger' | 'brand'; icon?: LucideIcon; title?: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  const tones = {
    info: 'border-sky-200 bg-sky-50 text-sky-800',
    warning: 'border-amber-200 bg-amber-50 text-amber-800',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    danger: 'border-rose-200 bg-rose-50 text-rose-800',
    brand: 'border-brand-200 bg-brand-50 text-brand-800',
  };
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border px-4 py-3 text-xs leading-relaxed', tones[tone], className)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className={cn(title && 'mt-0.5')}>{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function KeyValue({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-400">{label}</dt>
      <dd className="mt-1 text-sm font-medium text-ink-800">{children}</dd>
    </div>
  );
}
