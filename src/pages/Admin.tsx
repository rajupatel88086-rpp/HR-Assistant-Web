import { useState } from 'react';
import { Building2, CheckCircle2, CreditCard, Globe2, KeyRound, Lock, Mail, Plus, RefreshCcw, RotateCcw, Save, Settings2, ShieldCheck, Trash2, Users, Workflow, Webhook } from 'lucide-react';
import { useAppStore } from '../store';
import type { AppSettings, EmailTemplate, Role, WorkflowDef } from '../types';
import { Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, SearchInput, Select, StatCard, Tabs, Textarea, Toggle, toast } from '../components/ui';
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '../lib/permissions';
import { fmtDate, fullName, todayISO, uid } from '../lib/utils';

const TABS = [
  { id: 'company', label: 'Company profile' }, { id: 'workflows', label: 'Workflows' }, { id: 'email', label: 'Email templates' }, { id: 'roles', label: 'Roles & access' },
  { id: 'integrations', label: 'Integrations' }, { id: 'security', label: 'Security' }, { id: 'api', label: 'API & webhooks' }, { id: 'sandbox', label: 'Demo sandbox' },
];

export default function Admin() {
  const store = useAppStore();
  const { accounts, employees, settings, workflows, emailTemplates, integrations, apiWebhooks, recoveryTickets, auditLog, payrollRuns, session } = store;
  const me = accounts.find((a) => a.id === session?.accountId);
  const role = me?.role || 'employee';
  const isAdmin = ['super_admin', 'hr_admin'].includes(role);
  const isSuper = role === 'super_admin';

  const [tab, setTab] = useState('company');
  const [company, setCompany] = useState<Partial<AppSettings>>({});
  const [wfOpen, setWfOpen] = useState(false);
  const [wfForm, setWfForm] = useState({ name: '', trigger: '', description: '' });
  const [tplOpen, setTplOpen] = useState(false);
  const [tplEdit, setTplEdit] = useState<EmailTemplate | null>(null);
  const [whOpen, setWhOpen] = useState(false);
  const [whForm, setWhForm] = useState({ label: '', url: '', events: 'employee.created, employee.updated, payroll.locked' });
  const [resetOpen, setResetOpen] = useState(false);
  const [accountSearch, setAccountSearch] = useState('');
  const [ticketBusy, setTicketBusy] = useState<string | null>(null);

  const s = { ...settings, ...company };
  const setC = (patch: Partial<AppSettings>) => setCompany((prev) => ({ ...prev, ...patch }));
  const saveCompany = () => { store.updateSettings(company); setCompany({}); toast('Company settings saved and audit-logged.', 'success'); };

  const saveWorkflow = () => {
    if (!wfForm.name.trim() || !wfForm.trigger.trim()) { toast('Name and trigger are required.', 'error'); return; }
    const wf: WorkflowDef = { id: uid('WF'), name: wfForm.name.trim(), trigger: wfForm.trigger.trim(), description: wfForm.description || 'Custom approval workflow', active: true, steps: [{ id: uid('S'), name: 'Manager review', approverRole: 'Manager', slaHours: 24, escalationRole: 'HR Admin' }, { id: uid('S'), name: 'HR Admin approval', approverRole: 'HR Admin', slaHours: 48, escalationRole: 'Super Admin' }] };
    store.saveWorkflow(wf); toast(`Workflow "${wf.name}" created and activated.`, 'success'); setWfOpen(false); setWfForm({ name: '', trigger: '', description: '' });
  };
  const saveTpl = () => { if (!tplEdit) return; if (!tplEdit.subject.trim() || !tplEdit.body.trim()) { toast('Subject and body are required.', 'error'); return; } store.saveEmailTemplate({ ...tplEdit, updatedAt: todayISO() }); toast('Email template updated.', 'success'); setTplOpen(false); setTplEdit(null); };
  const saveWh = () => {
    const url = whForm.url.trim();
    if (!whForm.label.trim() || !/^https?:\/\/.+/i.test(url)) { toast('Enter a label and a valid http(s) URL.', 'error'); return; }
    store.saveApiWebhook({ id: uid('WH'), label: whForm.label.trim(), url, events: whForm.events.split(',').map((e) => e.trim()).filter(Boolean), active: true, secretPreview: `whsec_••••${Math.random().toString(36).slice(2, 6)}` });
    toast('Webhook saved. Use “Send test” in production to verify delivery.', 'success'); setWhOpen(false); setWhForm({ label: '', url: '', events: 'employee.created, employee.updated, payroll.locked' });
  };

  const pendingTickets = recoveryTickets.filter((t) => t.status === 'Pending HR Approval');
  const securityLog = auditLog.filter((a) => ['login', 'login_failed', 'logout', 'security'].includes(a.action)).slice(0, 12);
  const shownAccounts = accounts.filter((a) => { const e = employees.find((x) => x.id === a.employeeId); const q = accountSearch.trim().toLowerCase(); return !q || `${a.loginId} ${a.role} ${e ? fullName(e) : ''}`.toLowerCase().includes(q); });

  return (
    <div>
      <PageHeader eyebrow="Administration" title="Administration" subtitle="Company profile, approval workflows, email templates, role-based access, integrations, security controls, API webhooks and the demo sandbox."
        actions={!isAdmin ? <Badge tone="info">Limited admin access · {ROLE_LABELS[role]}</Badge> : <Badge tone="success"><ShieldCheck className="h-3 w-3" /> Signed in as {ROLE_LABELS[role]}</Badge>} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active user accounts" value={accounts.filter((a) => a.active).length} icon={Users} hint={`${accounts.length} total · ${accounts.filter((a) => a.mfaEnabled).length} MFA enforced`} tone="brand" />
        <StatCard label="Active workflows" value={workflows.filter((w) => w.active).length} icon={Workflow} hint={`${workflows.length} configured`} tone="purple" />
        <StatCard label="Connected integrations" value={integrations.filter((i) => i.connected).length} icon={Globe2} hint={`${integrations.length} available · simulated`} tone="info" />
        <StatCard label="Active webhooks" value={apiWebhooks.filter((w) => w.active).length} icon={Webhook} hint={`${apiWebhooks.length} endpoints`} tone="success" />
      </div>

      {!isAdmin && <InfoBanner tone="warning" className="mb-5" title="Read-only for Payroll Officer">Configuration changes are restricted to HR Admin and Super Admin. You can view workflows, integrations and security status.</InfoBanner>}

      <Tabs className="mb-5" active={tab} onChange={setTab} tabs={TABS} />

      {tab === 'company' && (
        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-2"><Building2 className="h-4 w-4 text-ink-400" /><h3 className="font-display text-base font-bold text-ink-900">Organisation profile</h3></div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Field label="Company name"><Input disabled={!isAdmin} value={s.companyName} onChange={(e) => setC({ companyName: e.target.value })} /></Field>
              <Field label="Legal entity name"><Input disabled={!isAdmin} value={s.legalName} onChange={(e) => setC({ legalName: e.target.value })} /></Field>
              <Field label="Support email"><Input disabled={!isAdmin} type="email" value={s.supportEmail} onChange={(e) => setC({ supportEmail: e.target.value })} /></Field>
              <Field label="Company address" className="sm:col-span-2"><Input disabled={!isAdmin} value={s.companyAddress} onChange={(e) => setC({ companyAddress: e.target.value })} /></Field>
              <Field label="Tax ID / CIN"><Input disabled={!isAdmin} value={s.companyTaxId} onChange={(e) => setC({ companyTaxId: e.target.value })} /></Field>
              <Field label="Reporting currency"><Select disabled={!isAdmin} value={s.currency} onChange={(e) => setC({ currency: e.target.value as AppSettings['currency'] })}>{['INR', 'USD', 'AED', 'GBP'].map((c) => <option key={c}>{c}</option>)}</Select></Field>
              <Field label="Financial year start (MM-DD)"><Input disabled={!isAdmin} value={s.financialYearStart} onChange={(e) => setC({ financialYearStart: e.target.value })} placeholder="04-01" /></Field>
              <Field label="Probation period (months)"><Input disabled={!isAdmin} type="number" min={0} max={12} value={s.probationMonths} onChange={(e) => setC({ probationMonths: Number(e.target.value) })} /></Field>
            </div>
            {isAdmin && <div className="mt-4 flex flex-wrap gap-2"><Button icon={Save} onClick={saveCompany} disabled={!Object.keys(company).length}>Save company profile</Button><Button variant="secondary" onClick={() => setCompany({})} disabled={!Object.keys(company).length}>Discard changes</Button></div>}
          </Card>
          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-2"><Settings2 className="h-4 w-4 text-ink-400" /><h3 className="font-display text-base font-bold text-ink-900">Work, attendance & payroll rules</h3></div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Field label="Weekly hour limit"><Input disabled={!isAdmin} type="number" value={s.weeklyHourLimit} onChange={(e) => setC({ weeklyHourLimit: Number(e.target.value) })} /></Field>
              <Field label="Daily hour limit"><Input disabled={!isAdmin} type="number" value={s.dailyHourLimit} onChange={(e) => setC({ dailyHourLimit: Number(e.target.value) })} /></Field>
              <Field label="Standard hours / day"><Input disabled={!isAdmin} type="number" step={0.5} value={s.standardHoursPerDay} onChange={(e) => setC({ standardHoursPerDay: Number(e.target.value) })} /></Field>
              <Field label="Weekly overtime cap (hrs)"><Input disabled={!isAdmin} type="number" value={s.overtimeCapWeekly} onChange={(e) => setC({ overtimeCapWeekly: Number(e.target.value) })} /></Field>
              <Field label="Overtime multiplier"><Input disabled={!isAdmin} type="number" step={0.1} value={s.overtimeMultiplier} onChange={(e) => setC({ overtimeMultiplier: Number(e.target.value) })} /></Field>
              <Field label="Payroll cutoff day"><Input disabled={!isAdmin} type="number" min={1} max={28} value={s.payrollCutoffDay} onChange={(e) => setC({ payrollCutoffDay: Number(e.target.value) })} /></Field>
              <Field label="PF rate (employee)"><Input disabled={!isAdmin} type="number" step={0.01} value={s.pfRate} onChange={(e) => setC({ pfRate: Number(e.target.value) })} /></Field>
              <Field label="Professional tax (₹ / month)"><Input disabled={!isAdmin} type="number" value={s.professionalTax} onChange={(e) => setC({ professionalTax: Number(e.target.value) })} /></Field>
              <Field label="Session timeout (minutes)"><Input disabled={!isAdmin} type="number" min={5} value={s.sessionTimeoutMinutes} onChange={(e) => setC({ sessionTimeoutMinutes: Number(e.target.value) })} /></Field>
              <Field label="Max login attempts"><Input disabled={!isAdmin} type="number" min={3} max={10} value={s.maxLoginAttempts} onChange={(e) => setC({ maxLoginAttempts: Number(e.target.value) })} /></Field>
              <Field label="Lockout duration (minutes)"><Input disabled={!isAdmin} type="number" min={5} value={s.lockoutMinutes} onChange={(e) => setC({ lockoutMinutes: Number(e.target.value) })} /></Field>
              <Field label="OTP validity (minutes)"><Input disabled={!isAdmin} type="number" min={1} max={15} value={s.otpValidityMinutes} onChange={(e) => setC({ otpValidityMinutes: Number(e.target.value) })} /></Field>
            </div>
            {isAdmin && <Button className="mt-4" icon={Save} onClick={saveCompany} disabled={!Object.keys(company).length}>Save rules</Button>}
          </Card>
        </div>
      )}

      {tab === 'workflows' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-ink-500">Workflows drive approvals, SLA timers and escalation. Toggle a workflow to pause or activate it.</p>{isAdmin && <Button size="sm" icon={Plus} onClick={() => { setWfForm({ name: '', trigger: '', description: '' }); setWfOpen(true); }}>New workflow</Button>}</div>
          <div className="grid gap-4 lg:grid-cols-2">
            {workflows.map((wf) => (
              <Card key={wf.id} className="p-5">
                <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wide text-brand-600">Trigger: {wf.trigger}</p><h3 className="mt-0.5 font-display text-base font-bold text-ink-900">{wf.name}</h3><p className="mt-1 text-xs leading-relaxed text-ink-600">{wf.description}</p></div><div className="shrink-0">{isAdmin ? <Toggle checked={wf.active} onChange={() => { store.toggleWorkflow(wf.id); toast(wf.active ? `${wf.name} paused.` : `${wf.name} activated.`, 'info'); }} /> : <Badge tone={wf.active ? 'success' : 'neutral'}>{wf.active ? 'Active' : 'Paused'}</Badge>}</div></div>
                <div className="mt-4 flex flex-wrap items-center gap-1.5">{wf.steps.map((st, i) => <span key={st.id} className="inline-flex items-center gap-1">{i > 0 && <span className="text-ink-300">→</span>}<span className="rounded-lg border border-ink-200 bg-ink-50/60 px-2.5 py-1.5 text-[11px]"><b className="text-ink-700">{st.name}</b> <span className="text-ink-500">· {st.approverRole} · {st.slaHours}h SLA → {st.escalationRole}</span></span></span>)}</div>
                <p className="mt-3 text-[10px] text-ink-400">{wf.lastRunAt ? `Last run ${fmtDate(wf.lastRunAt)}` : 'Not run yet'}</p>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'email' && (
        <Card className="overflow-hidden">
          <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Email & notification templates</h3><p className="text-[11px] text-ink-500">Templates for every lifecycle event. Variables like {'{{employee_name}}'} are replaced when an email is composed. Sending is simulated in this demo.</p></div>
          <div className="overflow-x-auto"><table className="table-base min-w-[760px]"><thead><tr><th>Template</th><th>Category</th><th>Subject</th><th>Variables</th><th>Updated</th><th className="text-right">Action</th></tr></thead><tbody>
            {emailTemplates.map((t) => <tr key={t.id}><td className="text-xs font-semibold text-ink-800">{t.name}</td><td><Badge tone="neutral">{t.category}</Badge></td><td className="max-w-[280px] truncate text-xs text-ink-600">{t.subject}</td><td><div className="flex max-w-[200px] flex-wrap gap-1">{t.variables.map((v) => <span key={v} className="rounded bg-ink-100 px-1.5 py-0.5 font-mono text-[10px] text-ink-600">{'{{' + v + '}}'}</span>)}</div></td><td className="text-xs text-ink-500">{fmtDate(t.updatedAt)}</td><td className="text-right">{isAdmin ? <Button size="xs" variant="secondary" onClick={() => { setTplEdit(t); setTplOpen(true); }}>Edit</Button> : <span className="text-[11px] text-ink-400">View only</span>}</td></tr>)}
          </tbody></table></div>
        </Card>
      )}

      {tab === 'roles' && (
        <div className="space-y-5">
          <Card className="p-5">
            <h3 className="text-sm font-bold text-ink-900">Role-based access model</h3>
            <p className="mt-0.5 text-xs text-ink-500">Eight roles with least-privilege navigation, field-level restrictions on salary, bank and medical data, and segregation of duties on payroll.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {(Object.keys(ROLE_LABELS) as Role[]).map((r) => <div key={r} className="rounded-xl border border-ink-100 p-3.5"><div className="flex items-center justify-between"><p className="text-xs font-bold text-ink-900">{ROLE_LABELS[r]}</p><Badge tone="neutral">{accounts.filter((a) => a.role === r).length} user{accounts.filter((a) => a.role === r).length === 1 ? '' : 's'}</Badge></div><p className="mt-1 text-[11px] leading-relaxed text-ink-500">{ROLE_DESCRIPTIONS[r]}</p></div>)}
            </div>
            <div className="mt-4 overflow-x-auto rounded-xl border border-ink-200"><table className="table-base min-w-[760px]"><thead><tr><th>Capability</th>{(Object.keys(ROLE_LABELS) as Role[]).map((r) => <th key={r} className="!text-center">{ROLE_LABELS[r]}</th>)}</tr></thead><tbody>
              {([['View own profile & payslips', ['super_admin', 'hr_admin', 'manager', 'employee', 'payroll_officer', 'recruiter', 'auditor', 'executive']], ['View all salaries & bank details', ['super_admin', 'hr_admin', 'payroll_officer']], ['Approve payroll run', ['super_admin', 'hr_admin', 'executive']], ['Prepare / submit payroll', ['super_admin', 'hr_admin', 'payroll_officer']], ['Manage roles, workflows & settings', ['super_admin', 'hr_admin']], ['Publish policies & announcements', ['super_admin', 'hr_admin', 'manager']], ['Restricted POSH / whistleblower cases', ['super_admin', 'hr_admin', 'auditor', 'executive']], ['View audit log', ['super_admin', 'hr_admin', 'auditor']]] as [string, Role[]][]).map(([cap, allowed]) => (
                <tr key={cap}><td className="text-xs font-medium text-ink-700">{cap}</td>{(Object.keys(ROLE_LABELS) as Role[]).map((r) => <td key={r} className="text-center text-xs">{allowed.includes(r) ? <span className="font-bold text-emerald-600">✓</span> : <span className="text-ink-300">—</span>}</td>)}</tr>
              ))}
            </tbody></table></div>
          </Card>
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-ink-100 p-4 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-bold text-ink-900">User accounts</h3><p className="text-[11px] text-ink-500">MFA is mandatory for HR Admin and Super Admin. Five wrong PIN attempts lock an account for 15 minutes.</p></div><SearchInput value={accountSearch} onChange={setAccountSearch} placeholder="Search accounts..." className="sm:w-56" /></div>
            <div className="overflow-x-auto"><table className="table-base min-w-[920px]"><thead><tr><th>User</th><th>Login ID</th><th>Role</th><th>MFA</th><th>Status</th><th>Last sign-in</th><th className="text-right">Admin actions</th></tr></thead><tbody>
              {shownAccounts.map((a) => { const e = employees.find((x) => x.id === a.employeeId); const locked = !!a.lockedUntil && a.lockedUntil > Date.now(); return (
                <tr key={a.id}><td><p className="text-xs font-semibold text-ink-800">{e ? fullName(e) : a.employeeId}</p><p className="text-[10px] text-ink-500">{a.employeeId}</p></td><td className="text-xs text-ink-600">{a.loginId}</td><td>{isAdmin && a.id !== me?.id ? <Select value={a.role} onChange={(e2) => { store.updateAccountRole(a.id, e2.target.value as Role); toast(`Role updated to ${ROLE_LABELS[e2.target.value as Role]}.`, 'success'); }} className="h-8 w-auto min-w-[130px] py-0 text-xs">{(Object.keys(ROLE_LABELS) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</Select> : <Badge tone="brand">{ROLE_LABELS[a.role]}</Badge>}</td><td><Badge tone={a.mfaEnabled ? 'success' : 'neutral'}>{a.mfaEnabled ? 'Required' : 'Optional'}</Badge></td><td><Badge tone={!a.active ? 'neutral' : locked || a.recoveryLocked ? 'danger' : 'success'}>{!a.active ? 'Disabled' : locked ? `Locked until ${new Date(a.lockedUntil!).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : a.recoveryLocked ? 'Recovery locked' : 'Active'}</Badge></td><td className="text-xs text-ink-500">{a.lastLoginAt ? fmtDate(a.lastLoginAt) : 'Never'}</td>
                  <td className="text-right">{isAdmin ? <div className="flex flex-wrap justify-end gap-1">{locked && <Button size="xs" onClick={() => { store.unlockAccount(a.id); toast('Login lock cleared.', 'success'); }}>Unlock</Button>}{a.id !== me?.id && <Button size="xs" variant="secondary" onClick={() => { store.toggleAccountActive(a.id); toast(a.active ? 'Account disabled.' : 'Account enabled.', 'info'); }}>{a.active ? 'Disable' : 'Enable'}</Button>}{a.id !== me?.id && <Button size="xs" variant="secondary" icon={KeyRound} onClick={async () => { await store.resetAccountPin(a.id); toast(`PIN reset for ${a.loginId}. New PIN is the demo PIN 1982; the user must change it at next sign-in (demo).`, 'success'); }}>Reset PIN</Button>}</div> : <span className="text-[11px] text-ink-400">Admin only</span>}</td></tr>
              ); })}
            </tbody></table></div>
          </Card>
        </div>
      )}

      {tab === 'integrations' && (
        <div>
          {!isAdmin && <InfoBanner tone="info" className="mb-4">Payroll Officer can view integration status. Connecting or disconnecting is limited to HR Admin and Super Admin.</InfoBanner>}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {integrations.map((i) => (
              <Card key={i.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-50 text-ink-700"><Globe2 className="h-5 w-5" /></span><Badge tone={i.connected ? 'success' : 'neutral'} dot>{i.connected ? 'Connected' : 'Not connected'}</Badge></div>
                <h3 className="mt-3 font-display text-base font-bold text-ink-900">{i.name}</h3>
                <p className="text-[11px] font-medium text-ink-400">{i.category} · {i.mode}</p>
                <p className="mt-2 flex-1 text-xs leading-relaxed text-ink-600">{i.description}</p>
                <p className="mt-3 text-[11px] text-ink-400">{i.connected ? `Last sync ${i.lastSyncAt ? fmtDate(i.lastSyncAt) : '—'}` : 'No sync yet'}{i.featured ? ' · Featured' : ''}</p>
                <Button size="sm" className="mt-3" variant={i.connected ? 'secondary' : 'primary'} disabled={!isAdmin} onClick={() => { store.toggleIntegration(i.id); toast(i.connected ? `${i.name} disconnected (simulated).` : `${i.name} connected (simulated). Configure credentials in the vendor console for production.`, 'info'); }}>{i.connected ? 'Disconnect' : 'Connect'}</Button>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="PIN recovery requests" value={pendingTickets.length} icon={Lock} hint="Pending HR Admin approval" tone={pendingTickets.length ? 'warning' : 'success'} />
            <StatCard label="Failed logins (recent)" value={securityLog.filter((a) => a.action === 'login_failed').length} icon={ShieldCheck} hint="In latest security events" tone="info" />
            <StatCard label="MFA enforced accounts" value={accounts.filter((a) => a.mfaEnabled).length} icon={KeyRound} hint="Mandatory for HR Admin & Super Admin" tone="brand" />
            <StatCard label="Session inactivity lock" value={`${settings.sessionTimeoutMinutes} min`} icon={Lock} hint="Configurable in company rules" tone="purple" />
          </div>
          <Card className="overflow-hidden">
            <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Forgot-PIN recovery queue</h3><p className="text-[11px] text-ink-500">After 3 failed OTP attempts, the account is recovery-locked and a ticket is raised. HR Admin verifies identity and approves. <b>Demo shortcut:</b> there is no real identity check — approving here simulates an in-person verification.</p></div>
            {!recoveryTickets.length ? <EmptyState icon={Lock} title="No PIN recovery requests" description="Recovery tickets appear here when an employee fails OTP verification 3 times." /> : (
              <div className="divide-y divide-ink-100">{recoveryTickets.map((t) => { const a = accounts.find((x) => x.id === t.accountId); const e = employees.find((x) => x.id === a?.employeeId); return (
                <div key={t.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-bold text-ink-800">{t.id} · {e ? fullName(e) : t.accountId} <span className="font-normal text-ink-500">({a?.loginId} · {a ? ROLE_LABELS[a.role] : ''})</span></p><p className="mt-0.5 text-[11px] text-ink-500">Requested {new Date(t.createdAt).toLocaleString('en-IN')} {t.resolvedBy ? `· ${t.status} by ${t.resolvedBy}` : ''}</p></div><div className="flex flex-wrap items-center gap-2"><Badge tone={t.status === 'Pending HR Approval' ? 'warning' : t.status === 'Approved' ? 'success' : 'danger'}>{t.status}</Badge>{t.status === 'Pending HR Approval' && isAdmin && <><Button size="xs" icon={CheckCircle2} loading={ticketBusy === t.id} onClick={async () => { setTicketBusy(t.id); await store.resolveRecoveryTicket(t.id, 'Approved'); setTicketBusy(null); toast('Recovery approved. The employee can now reset their PIN with a new OTP.', 'success'); }}>Approve recovery</Button><Button size="xs" variant="secondary" onClick={async () => { setTicketBusy(t.id); await store.resolveRecoveryTicket(t.id, 'Rejected'); setTicketBusy(null); toast('Recovery request rejected.', 'info'); }}>Reject</Button></>}</div></div>
              ); })}</div>
            )}
          </Card>
          <Card className="overflow-hidden">
            <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Recent security events</h3><p className="text-[11px] text-ink-500">Full trail in Audit Log. Every sign-in, failure, lockout and PIN change is recorded.</p></div>
            <div className="overflow-x-auto"><table className="table-base min-w-[680px]"><thead><tr><th>Time</th><th>User</th><th>Action</th><th>Details</th><th>IP</th></tr></thead><tbody>
              {securityLog.map((a) => <tr key={a.id}><td className="whitespace-nowrap text-xs text-ink-600">{fmtDate(a.timestamp)} {a.timestamp.slice(11, 16)}</td><td className="text-xs font-semibold text-ink-800">{a.actorName}</td><td><Badge tone={a.action === 'login_failed' ? 'danger' : a.action === 'security' ? 'warning' : 'success'}>{a.action.replace('_', ' ')}</Badge></td><td className="max-w-[360px] text-xs text-ink-600">{a.description}</td><td className="font-mono text-[11px] text-ink-400">{a.ip}</td></tr>)}
            </tbody></table></div>
          </Card>
        </div>
      )}

      {tab === 'api' && (
        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h3 className="font-display text-base font-bold text-ink-900">Outbound webhooks</h3><p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-600">NovaHR sends signed event payloads (HMAC-SHA256 in the <code className="rounded bg-ink-100 px-1">X-NovaHR-Signature</code> header) to your endpoints. In this demo webhooks are configuration only and no HTTP calls are made.</p></div>{isAdmin && isSuper && <Button size="sm" icon={Plus} onClick={() => setWhOpen(true)}>Add webhook</Button>}</div>
          </Card>
          {!apiWebhooks.length ? <EmptyState icon={Webhook} title="No webhooks configured" description="Add an endpoint to receive employee, payroll and approval events." /> : (
            <div className="space-y-3">
              {apiWebhooks.map((w) => (
                <Card key={w.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0"><p className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink-900">{w.label}{w.active ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Paused</Badge>}</p><p className="mt-0.5 break-all font-mono text-[11px] text-ink-500">{w.url}</p><div className="mt-1.5 flex flex-wrap gap-1">{w.events.map((ev) => <span key={ev} className="rounded-md bg-ink-100 px-1.5 py-0.5 font-mono text-[10px] text-ink-600">{ev}</span>)}</div><p className="mt-1.5 text-[10px] text-ink-400">Signing secret: {w.secretPreview} · {w.lastDeliveryAt ? `Last delivery ${fmtDate(w.lastDeliveryAt)}` : 'Never delivered'}</p></div>
                  {isAdmin && <div className="flex shrink-0 flex-wrap gap-2"><Button size="xs" variant="secondary" onClick={() => { store.toggleApiWebhook(w.id); toast(w.active ? `${w.label} paused.` : `${w.label} activated.`, 'info'); }}>{w.active ? 'Pause' : 'Activate'}</Button><Button size="xs" variant="secondary" onClick={() => toast(`Test event queued for ${w.label} (simulated — no real HTTP request is sent in this demo).`, 'info')}>Send test</Button><Button size="xs" variant="ghost" icon={Trash2} onClick={() => { store.saveApiWebhook({ ...w, active: false }); toast(`${w.label} paused. Webhook deletion is disabled in the demo to preserve audit history.`, 'info'); }}>Remove</Button></div>}
                </Card>
              ))}
            </div>
          )}
          <Card className="p-5">
            <h3 className="text-sm font-bold text-ink-900">Inbound REST API (reference)</h3>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <div className="rounded-xl bg-ink-900 p-4 font-mono text-[11px] leading-relaxed text-slate-200"><p><span className="text-emerald-400">GET</span> /api/v1/employees?status=Active</p><p><span className="text-emerald-400">GET</span> /api/v1/reports/attendance?from=YYYY-MM-DD</p><p><span className="text-amber-300">POST</span> /api/v1/webhooks/test</p><p className="text-slate-400">Authorization: Bearer &lt;TOKEN&gt;</p><p className="text-slate-400">X-Request-Id: &lt;uuid&gt;</p></div>
              <div className="rounded-xl border border-ink-200 p-4 text-xs leading-relaxed text-ink-600"><p className="font-bold text-ink-800">Events available</p><p className="mt-1">employee.created · employee.updated · leave.approved · payroll.submitted · payroll.approved · payroll.locked · offer.accepted · ticket.created</p><p className="mt-2 text-[11px] text-ink-400">Production hardening: OAuth2 client credentials, token scopes, IP allowlist, rate limits (429), idempotency keys and retries with exponential backoff.</p></div>
            </div>
          </Card>
        </div>
      )}

      {tab === 'sandbox' && (
        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <div className="flex items-start gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><RotateCcw className="h-5 w-5" /></span><div><h3 className="font-display text-base font-bold text-ink-900">Demo sandbox</h3><p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-600">All NovaHR data lives in this browser's localStorage (<code className="rounded bg-ink-100 px-1">novahr-store-v2</code>) and is persisted across refreshes. Resetting clears all changes and restores the seeded demo company, including demo accounts with PIN 1982.</p></div></div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-ink-100 p-3.5"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Seed version</p><p className="mt-1 text-sm font-bold text-ink-900">v{store.seedVersion}</p></div>
              <div className="rounded-xl border border-ink-100 p-3.5"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Initialised</p><p className="mt-1 text-sm font-bold text-ink-900">{fmtDate(store.initializedAt)}</p></div>
              <div className="rounded-xl border border-ink-100 p-3.5"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Payroll runs stored</p><p className="mt-1 text-sm font-bold text-ink-900">{payrollRuns.length}</p></div>
            </div>
            <div className="mt-4"><Button variant="danger" icon={RefreshCcw} disabled={!isAdmin} onClick={() => setResetOpen(true)}>Reset demo data</Button>{!isAdmin && <p className="mt-2 text-[11px] text-ink-500">Only HR Admin and Super Admin can reset the demo workspace.</p>}</div>
          </Card>
          <Card className="p-5">
            <h3 className="text-sm font-bold text-ink-900">What is real vs simulated</h3>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <div><p className="text-xs font-bold text-emerald-700">Working in this demo</p><ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-ink-600"><li>• Full workflows: requests, approvals, payroll, hiring, onboarding, exits, performance, learning, helpdesk, compliance</li><li>• Role-based navigation and field-level restrictions, audit logging of every action</li><li>• PBKDF2 PIN hashing, lockouts, MFA step, OTP recovery, inactivity lock</li><li>• Real CSV/XLSX/PDF file generation in the browser</li><li>• Persistence in localStorage with refresh-safe sessions</li></ul></div>
              <div><p className="text-xs font-bold text-amber-700">Simulated for the demo</p><ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-ink-600"><li>• No server/database — data stays in this browser and is not shared between devices</li><li>• Emails, SMS, calendar invites, e-sign and OCR are simulated in-app</li><li>• OTPs are shown on screen instead of being sent</li><li>• SSO, biometric, job-board and accounting integrations are configuration toggles</li><li>• Nova AI answers from local data with rules — no external LLM call</li></ul></div>
            </div>
          </Card>
        </div>
      )}

      <Modal open={wfOpen} onClose={() => setWfOpen(false)} title="New approval workflow" description="A new workflow starts with a two-step chain: Manager review (24h SLA) → HR Admin approval (48h SLA)." size="md" footer={<><Button variant="secondary" onClick={() => setWfOpen(false)}>Cancel</Button><Button icon={Plus} onClick={saveWorkflow}>Create workflow</Button></>}>
        <div className="grid gap-4"><Field label="Workflow name" required><Input value={wfForm.name} onChange={(e) => setWfForm({ ...wfForm, name: e.target.value })} placeholder="e.g. Business travel approval" /></Field><Field label="Trigger event" required><Input value={wfForm.trigger} onChange={(e) => setWfForm({ ...wfForm, trigger: e.target.value })} placeholder="e.g. Travel request submitted" /></Field><Field label="Description"><Textarea className="min-h-[70px]" value={wfForm.description} onChange={(e) => setWfForm({ ...wfForm, description: e.target.value })} placeholder="When does this workflow run and what does it approve?" /></Field></div>
      </Modal>

      <Modal open={tplOpen && !!tplEdit} onClose={() => { setTplOpen(false); setTplEdit(null); }} title="Edit email template" description={tplEdit ? `${tplEdit.name} · available variables: ${tplEdit.variables.map((v) => `{{${v}}}`).join(', ')}` : ''} size="lg" footer={<><Button variant="secondary" onClick={() => { setTplOpen(false); setTplEdit(null); }}>Cancel</Button><Button icon={Save} onClick={saveTpl}>Save template</Button></>}>
        {tplEdit && <div className="grid gap-4"><Field label="Subject" required><Input value={tplEdit.subject} onChange={(e) => setTplEdit({ ...tplEdit, subject: e.target.value })} /></Field><Field label="Body" required><Textarea className="min-h-[200px] font-mono text-xs" value={tplEdit.body} onChange={(e) => setTplEdit({ ...tplEdit, body: e.target.value })} /></Field><div className="rounded-xl bg-ink-50 p-3 text-[11px] text-ink-500"><b className="text-ink-700">Preview:</b> {tplEdit.body.slice(0, 180).replace(/\n/g, ' ')}…</div></div>}
      </Modal>

      <Modal open={whOpen} onClose={() => setWhOpen(false)} title="Add webhook endpoint" description="Events are delivered as JSON POST requests. In production, verify the HMAC signature before processing." size="md" footer={<><Button variant="secondary" onClick={() => setWhOpen(false)}>Cancel</Button><Button icon={Plus} onClick={saveWh}>Save webhook</Button></>}>
        <div className="grid gap-4"><Field label="Label" required><Input value={whForm.label} onChange={(e) => setWhForm({ ...whForm, label: e.target.value })} placeholder="e.g. HRIS data warehouse" /></Field><Field label="Endpoint URL" required><Input value={whForm.url} onChange={(e) => setWhForm({ ...whForm, url: e.target.value })} placeholder="https://example.com/hooks/novahr" /></Field><Field label="Events (comma-separated)" required hint="e.g. employee.created, employee.updated, payroll.locked"><Input value={whForm.events} onChange={(e) => setWhForm({ ...whForm, events: e.target.value })} /></Field></div>
      </Modal>

      <Modal open={resetOpen} onClose={() => setResetOpen(false)} title="Reset all workspace data?" description="This clears every change made in this browser and signs you out. The initial workspace is restored on reload. This cannot be undone." size="md" footer={<><Button variant="secondary" onClick={() => setResetOpen(false)}>Cancel</Button><Button variant="danger" icon={RefreshCcw} onClick={() => { store.resetDemoData(); }}>Yes, reset data</Button></>}>
        <InfoBanner tone="danger" title="You will lose all local changes">Requests, approvals, new employees, payroll runs, messages and preferences created in this browser will be deleted. Seeded accounts return with demo PIN 1982.</InfoBanner>
      </Modal>
    </div>
  );
}
