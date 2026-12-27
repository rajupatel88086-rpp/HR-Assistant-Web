import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, Briefcase, CalendarDays, ChartNoAxesCombined, ChevronLeft, ChevronRight, Clock, Command, FileText, FolderOpen, GraduationCap,
  HeartPulse, LayoutDashboard, LifeBuoy, LockKeyhole, LogOut, Megaphone, Menu, Network, ReceiptText, ScrollText, Search, Settings2,
  Shield, ShieldCheck, Sparkles, TableProperties, Target, UserCircle, UserMinus, UserPlus, Users, Wallet, X, type LucideIcon,
} from 'lucide-react';
import { useAppStore } from '../store';
import { NAV, ROLE_LABELS, canAccess, navForRole, type NavItem } from '../lib/permissions';
import { t } from '../lib/i18n';
import { cn, fullName, timeAgo } from '../lib/utils';
import { Avatar, Button, Input, statusTone } from './ui';

export const NAV_ICONS: Record<string, LucideIcon> = {
  LayoutDashboard, UserCircle, Sparkles, Users, Network, FolderOpen, Briefcase, UserPlus, UserMinus, Target, GraduationCap, Clock,
  CalendarDays, Wallet, HeartPulse, ReceiptText, Megaphone, LifeBuoy, ChartNoAxesCombined, TableProperties, ShieldCheck, Settings2, ScrollText,
};

export function BrandMark({ size = 'md', light = false }: { size?: 'sm' | 'md' | 'lg'; light?: boolean }) {
  const box = size === 'lg' ? 'h-11 w-11 rounded-[14px]' : size === 'sm' ? 'h-8 w-8 rounded-[10px]' : 'h-9 w-9 rounded-xl';
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-brand-500 via-brand-600 to-indigo-800 shadow-lg shadow-brand-900/30', box)}>
      <svg viewBox="0 0 24 24" className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} fill="none" aria-hidden="true">
        <path d="M5 18V7.2c0-.8 1-1.1 1.4-.5L12 13l5.6-6.3c.4-.6 1.4-.3 1.4.5V18" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="12" cy="17.5" r="1.5" fill="white" />
      </svg>
    </span>
  );
}

/* --------------------------------- Sidebar --------------------------------- */
function Sidebar({ mobileOpen, onCloseMobile }: { mobileOpen: boolean; onCloseMobile: () => void }) {
  const session = useAppStore((s) => s.session);
  const accounts = useAppStore((s) => s.accounts);
  const employees = useAppStore((s) => s.employees);
  const settings = useAppStore((s) => s.settings);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const language = useAppStore((s) => s.language);
  const logout = useAppStore((s) => s.logout);
  const navigate = useNavigate();
  const account = accounts.find((a) => a.id === session?.accountId);
  const employee = employees.find((e) => e.id === account?.employeeId);
  if (!account || !employee) return null;
  const groups = navForRole(account.role);
  const activeCount = employees.filter((e) => e.status !== 'Terminated').length;

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-ink-950/50 backdrop-blur-sm lg:hidden" onClick={onCloseMobile} />}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-white/5 bg-[#0b1120] text-slate-300 transition-all duration-300 lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
          collapsed ? 'w-[82px]' : 'w-[270px]'
        )}
      >
        <div className={cn('flex h-16 items-center gap-2.5 border-b border-white/[0.06] px-4', collapsed && 'justify-center px-2')}>
          <BrandMark />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="font-display text-[17px] font-extrabold tracking-tight text-white">NovaHR</p>
              <p className="text-[10px] font-medium tracking-wide text-slate-500">PEOPLE OS</p>
            </div>
          )}
          <button onClick={onCloseMobile} className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden" aria-label="Close menu">
            <X className="h-4 w-4" />
          </button>
        </div>

        {!collapsed && (
          <div className="px-3 pt-4">
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.04] px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-orange-500 text-[11px] font-black text-amber-950">N</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-white">{settings.companyName}</p>
                  <p className="text-[10px] text-slate-400">India · {activeCount} employees</p>
                </div>

              </div>
            </div>
          </div>
        )}

        <nav className="no-scrollbar flex-1 overflow-y-auto px-3 py-4">
          {groups.map((group) => (
            <div key={group.label} className="mb-4 last:mb-0">
              {!collapsed && (
                <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                  {language === 'hi' ? group.label : group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = NAV_ICONS[item.icon] || LayoutDashboard;
                  const label = t(language, item.labelKey, item.label);
                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      onClick={onCloseMobile}
                      title={collapsed ? label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-all duration-150',
                          collapsed && 'justify-center px-0',
                          isActive ? 'bg-white/[0.09] text-white shadow-inner' : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-400" />}
                          <Icon className={cn('h-[17px] w-[17px] shrink-0 transition-colors', isActive ? 'text-brand-300' : 'text-slate-500 group-hover:text-slate-300')} />
                          {!collapsed && <span className="truncate">{label}</span>}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/[0.06] p-3">
          {!collapsed && (
            <div className="mb-3 rounded-xl bg-gradient-to-br from-white/[0.07] to-white/[0.02] p-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Shield className="h-3.5 w-3.5 text-emerald-400" /> Secure by design
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-slate-400">Hashed PINs, role-based access, MFA for admins and a full audit trail.</p>
            </div>
          )}
          <div className={cn('flex items-center gap-2.5 rounded-xl px-2 py-1.5', collapsed && 'justify-center px-0')}>
            <Avatar employee={employee} size="sm" />
            {!collapsed && (
              <>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-white">{fullName(employee)}</p>
                  <p className="truncate text-[10px] text-slate-400">{ROLE_LABELS[account.role]}</p>
                </div>
                <button
                  onClick={() => {
                    logout();
                    navigate('/login');
                  }}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
          <button
            onClick={toggleSidebar}
            className="mt-2 hidden w-full items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-500 transition hover:bg-white/[0.05] hover:text-slate-300 lg:flex"
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <><ChevronLeft className="h-3.5 w-3.5" /> Collapse</>}
          </button>
        </div>
      </aside>
    </>
  );
}

/* ------------------------------ Command palette ---------------------------- */
interface PaletteResult { id: string; type: string; title: string; subtitle: string; path: string; icon: LucideIcon }

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const employees = useAppStore((s) => s.employees);
  const candidates = useAppStore((s) => s.candidates);
  const policies = useAppStore((s) => s.policies);
  const session = useAppStore((s) => s.session);
  const accounts = useAppStore((s) => s.accounts);
  const departments = useAppStore((s) => s.departments);
  const account = accounts.find((a) => a.id === session?.accountId);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const results = useMemo<PaletteResult[]>(() => {
    if (!account) return [];
    const q = query.trim().toLowerCase();
    const out: PaletteResult[] = [];
    const pages: NavItem[] = NAV.flatMap((g) => g.items).filter((i) => (i.roles === 'all' || i.roles.includes(account.role)) && canAccess(account.role, i.path));
    pages.forEach((p) => {
      if (!q || `${p.label} ${p.keywords || ''}`.toLowerCase().includes(q)) out.push({ id: `page-${p.path}`, type: 'Page', title: p.label, subtitle: p.group, path: p.path, icon: NAV_ICONS[p.icon] || LayoutDashboard });
    });
    if (q) {
      employees
        .filter((e) => e.status !== 'Terminated' && `${e.firstName} ${e.lastName} ${e.email} ${e.designation} ${e.id}`.toLowerCase().includes(q))
        .slice(0, 5)
        .forEach((e) => out.push({ id: `emp-${e.id}`, type: 'People', title: fullName(e), subtitle: `${e.designation} · ${e.id}`, path: `/employees?focus=${e.id}`, icon: Users }));
      candidates
        .filter((c) => `${c.name} ${c.email} ${c.skills.join(' ')}`.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((c) => out.push({ id: `cand-${c.id}`, type: 'Candidates', title: c.name, subtitle: `Stage: ${c.stage}`, path: `/recruitment?tab=pipeline&candidate=${c.id}`, icon: Briefcase }));
      policies
        .filter((p) => `${p.title} ${p.content} ${p.category}`.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((p) => out.push({ id: `pol-${p.id}`, type: 'Policies', title: p.title, subtitle: `Version ${p.version}`, path: `/announcements?tab=policies&policy=${p.id}`, icon: FileText }));
    }
    return out.slice(0, 14);
  }, [query, account, employees, candidates, policies]);

  const go = (r: PaletteResult) => {
    navigate(r.path);
    onClose();
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[110] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-ink-950/50 backdrop-blur-[3px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-[var(--shadow-pop)] animate-scale-in">
        <div className="flex items-center gap-3 border-b border-ink-100 px-4">
          <Search className="h-4 w-4 text-ink-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0]) go(results[0]);
            }}
            placeholder="Search people, candidates, policies or pages..."
            className="h-13 flex-1 bg-transparent py-4 text-sm text-ink-900 outline-none placeholder:text-ink-400"
          />
          <kbd className="hidden rounded-md border border-ink-200 bg-ink-50 px-1.5 py-0.5 text-[10px] font-semibold text-ink-500 sm:block">ESC</kbd>
        </div>
        <div className="max-h-[56vh] overflow-y-auto p-2">
          {!results.length && (
            <div className="px-4 py-10 text-center text-sm text-ink-500">No results for “{query}”. Try a name, page or keyword.</div>
          )}
          {results.map((r, idx) => {
            const Icon = r.icon;
            return (
              <button key={r.id} onClick={() => go(r)} className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-ink-50', idx === 0 && 'bg-brand-50/60')}>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-ink-600 ring-1 ring-ink-200">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink-800">{r.title}</span>
                  <span className="block truncate text-xs text-ink-500">{r.subtitle}</span>
                </span>
                <span className="rounded-md bg-ink-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink-500">{r.type}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between border-t border-ink-100 bg-ink-50/60 px-4 py-2.5 text-[11px] text-ink-500">
          <span>Jump to people, roles and policies instantly</span>
          <span className="flex items-center gap-1"><Command className="h-3 w-3" /> K to open</span>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------- Topbar ---------------------------------- */
function Topbar({ onMenu, onSearch }: { onMenu: () => void; onSearch: () => void }) {
  const session = useAppStore((s) => s.session);
  const accounts = useAppStore((s) => s.accounts);
  const employees = useAppStore((s) => s.employees);
  const notifications = useAppStore((s) => s.notifications);
  const markRead = useAppStore((s) => s.markNotificationRead);
  const markAllRead = useAppStore((s) => s.markAllNotificationsRead);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const logout = useAppStore((s) => s.logout);
  const [panel, setPanel] = useState<'none' | 'notif' | 'user'>('none');
  const navigate = useNavigate();
  const account = accounts.find((a) => a.id === session?.accountId);
  const employee = employees.find((e) => e.id === account?.employeeId);
  if (!account || !employee) return null;
  const mine = notifications.filter((n) => n.userId === account.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const unread = mine.filter((n) => !n.read).length;

  const dotStyle: Record<string, string> = { info: 'bg-sky-500', approval: 'bg-amber-500', warning: 'bg-rose-500', success: 'bg-emerald-500' };

  return (
    <header className="glass sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-ink-200/70 px-4 sm:px-6 lg:px-8">
      <button onClick={onMenu} className="rounded-xl p-2 text-ink-600 hover:bg-ink-100 lg:hidden" aria-label="Open menu">
        <Menu className="h-5 w-5" />
      </button>

      <button onClick={onSearch} className="group hidden h-10 w-full max-w-xs items-center gap-2.5 rounded-xl border border-ink-200/80 bg-white/70 px-3.5 text-left text-sm text-ink-400 shadow-sm transition hover:border-ink-300 hover:bg-white md:flex">
        <Search className="h-4 w-4" />
        <span className="flex-1 truncate">{t(language, 'common.search', 'Search anything...')}</span>
        <kbd className="flex items-center gap-0.5 rounded-md border border-ink-200 bg-ink-50 px-1.5 py-0.5 text-[10px] font-semibold text-ink-500"><Command className="h-2.5 w-2.5" />K</kbd>
      </button>
      <button onClick={onSearch} className="rounded-xl p-2 text-ink-600 hover:bg-ink-100 md:hidden" aria-label="Search">
        <Search className="h-5 w-5" />
      </button>

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">

        <button
          onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
          className="hidden h-9 items-center gap-1.5 rounded-xl border border-ink-200 bg-white px-3 text-xs font-bold text-ink-600 transition hover:bg-ink-50 sm:flex"
          title="Switch language"
        >
          <span className={cn(language === 'en' && 'text-brand-600')}>EN</span>
          <span className="text-ink-300">/</span>
          <span className={cn(language === 'hi' && 'text-brand-600')}>हिं</span>
        </button>

        <div className="relative">
          <button
            onClick={() => setPanel(panel === 'notif' ? 'none' : 'notif')}
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-ink-200 bg-white text-ink-600 transition hover:bg-ink-50"
            aria-label={`Notifications (${unread} unread)`}
          >
            <Bell className="h-4 w-4" />
            {unread > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white ring-2 ring-white">
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </button>
          {panel === 'notif' && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setPanel('none')} />
              <div className="absolute right-0 z-40 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-[var(--shadow-pop)] animate-scale-in">
                <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3">
                  <div>
                    <p className="font-display text-sm font-bold text-ink-900">Notifications</p>
                    <p className="text-[11px] text-ink-500">{unread} unread · {mine.length} total</p>
                  </div>
                  <button onClick={markAllRead} className="text-[11px] font-semibold text-brand-600 hover:text-brand-700">Mark all read</button>
                </div>
                <div className="max-h-[380px] overflow-y-auto">
                  {!mine.length && <p className="px-4 py-10 text-center text-sm text-ink-500">You are all caught up.</p>}
                  {mine.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => {
                        markRead(n.id);
                        setPanel('none');
                        if (n.link) navigate(n.link);
                      }}
                      className={cn('flex w-full items-start gap-3 border-b border-ink-100 px-4 py-3 text-left transition last:border-0 hover:bg-ink-50', !n.read && 'bg-brand-50/40')}
                    >
                      <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', dotStyle[n.type] || 'bg-sky-500')} />
                      <span className="min-w-0 flex-1">
                        <span className={cn('block text-[13px] leading-snug', n.read ? 'font-medium text-ink-700' : 'font-bold text-ink-900')}>{n.title}</span>
                        <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-ink-500">{n.message}</span>
                        <span className="mt-1 block text-[10px] font-medium text-ink-400">{timeAgo(n.createdAt)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="relative">
          <button onClick={() => setPanel(panel === 'user' ? 'none' : 'user')} className="flex items-center gap-2 rounded-xl p-0.5 pr-1 transition hover:bg-ink-100/70" aria-label="Account menu">
            <Avatar employee={employee} size="sm" />
            <div className="hidden text-left lg:block">
              <p className="max-w-[120px] truncate text-xs font-bold leading-tight text-ink-800">{fullName(employee)}</p>
              <p className="text-[10px] text-ink-500">{ROLE_LABELS[account.role]}</p>
            </div>
          </button>
          {panel === 'user' && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setPanel('none')} />
              <div className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-[var(--shadow-pop)] animate-scale-in">
                <div className="flex items-center gap-3 border-b border-ink-100 px-4 py-3.5">
                  <Avatar employee={employee} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink-900">{fullName(employee)}</p>
                    <p className="truncate text-[11px] text-ink-500">{employee.email}</p>
                    <span className="mt-1 inline-flex rounded-md bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">{ROLE_LABELS[account.role]}</span>
                  </div>
                </div>
                <div className="p-1.5 text-sm">
                  <button onClick={() => { setPanel('none'); navigate('/workspace'); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-ink-700 hover:bg-ink-50"><UserCircle className="h-4 w-4 text-ink-400" /> My Workspace</button>
                  {['super_admin', 'hr_admin'].includes(account.role) && (
                    <button onClick={() => { setPanel('none'); navigate('/admin'); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-ink-700 hover:bg-ink-50"><Settings2 className="h-4 w-4 text-ink-400" /> Administration</button>
                  )}
                  <button
                    onClick={() => {
                      setPanel('none');
                      logout();
                      navigate('/login');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" /> Sign out
                  </button>
                </div>
                <div className="border-t border-ink-100 bg-ink-50/60 px-4 py-2.5 text-[10px] leading-relaxed text-ink-400">Session locks automatically after 15 minutes of inactivity.</div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

/* -------------------------------- Lock screen ------------------------------ */
export function LockScreen() {
  const session = useAppStore((s) => s.session);
  const accounts = useAppStore((s) => s.accounts);
  const employees = useAppStore((s) => s.employees);
  const settings = useAppStore((s) => s.settings);
  const unlockSession = useAppStore((s) => s.unlockSession);
  const logout = useAppStore((s) => s.logout);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const account = accounts.find((a) => a.id === session?.accountId);
  const employee = employees.find((e) => e.id === account?.employeeId);
  if (!session || !account || !employee) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{4}$/.test(pin)) {
      setError('Enter your 4-digit PIN.');
      return;
    }
    setBusy(true);
    const res = await unlockSession(pin);
    setBusy(false);
    if (!res.ok) {
      setError(res.message || 'Unable to unlock.');
      setPin('');
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-ink-950/80 p-4 backdrop-blur-xl">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-white p-7 shadow-[var(--shadow-pop)] animate-scale-in">
        <div className="flex justify-center"><BrandMark size="lg" /></div>
        <div className="mt-5 flex flex-col items-center text-center">
          <Avatar employee={employee} size="lg" />
          <h2 className="mt-3 font-display text-xl font-bold text-ink-900">Welcome back, {employee.firstName}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-500"><LockKeyhole className="h-3.5 w-3.5" /> Session locked after {settings.sessionTimeoutMinutes} minutes of inactivity</p>
        </div>
        <form onSubmit={submit} className="mt-6">
          <label className="field-label text-center">Enter your 4-digit PIN to continue</label>
          <Input
            type="password"
            inputMode="numeric"
            autoFocus
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="••••"
            className="h-12 text-center font-display text-2xl tracking-[0.6em]"
            aria-label="4-digit PIN"
          />
          {error && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>}
          <Button type="submit" className="mt-4 w-full" loading={busy}>Unlock workspace</Button>
        </form>
        <div className="mt-4 flex items-center justify-between text-[11px] text-ink-500">
          <button onClick={logout} className="font-semibold text-ink-600 hover:text-ink-900">Sign in as another user</button>

        </div>
      </div>
    </div>
  );
}

/* --------------------------------- Shell ----------------------------------- */
export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-[#f5f6fa]">
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      <div className={cn('transition-[padding] duration-300', collapsed ? 'lg:pl-[82px]' : 'lg:pl-[270px]')}>
        <Topbar onMenu={() => setMobileOpen(true)} onSearch={() => setSearchOpen(true)} />
        <main ref={scrollRef} className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div key={location.pathname} className="animate-fade-up">
            <Outlet />
          </div>
        </main>
      </div>
      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

/* ------------------------------ Access denied ------------------------------ */
export function AccessDenied() {
  const session = useAppStore((s) => s.session);
  const accounts = useAppStore((s) => s.accounts);
  const account = accounts.find((a) => a.id === session?.accountId);
  const navigate = useNavigate();
  return (
    <div className="card mx-auto mt-10 max-w-lg p-10 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600"><Shield className="h-6 w-6" /></span>
      <h1 className="mt-4 font-display text-xl font-bold text-ink-900">Access restricted</h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-500">
        Your role {account ? `(${ROLE_LABELS[account.role]})` : ''} does not have permission to view this page. This is enforced by role-based access control.
      </p>
      <Button className="mt-5" onClick={() => navigate('/dashboard')}>Back to Home</Button>
    </div>
  );
}
