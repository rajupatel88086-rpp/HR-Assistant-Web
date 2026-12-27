import { useMemo, useState } from 'react';
import { Bell, CheckCircle2, ClipboardList, Clock, FileSignature, Mail, Plus, Sparkles, Upload, UserPlus, Users } from 'lucide-react';
import { useAppStore } from '../store';
import type { OnboardingRecord, OnboardingTask, OnboardingTemplate } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, Select, StatCard, Tabs, Textarea, toast } from '../components/ui';
import { addDays, cn, fmtDate, fullName, todayISO, uid } from '../lib/utils';

const CLASS_COLORS: Record<string, string> = { 'IT Setup': 'bg-sky-50 text-sky-700', Documents: 'bg-amber-50 text-amber-700', Policy: 'bg-violet-50 text-violet-700', Training: 'bg-emerald-50 text-emerald-700', Buddy: 'bg-pink-50 text-pink-700', Other: 'bg-slate-100 text-slate-600' };

export default function Onboarding() {
  const employees = useAppStore((s) => s.employees);
  const departments = useAppStore((s) => s.departments);
  const records = useAppStore((s) => s.onboardingRecords);
  const templates = useAppStore((s) => s.onboardingTemplates);
  const accounts = useAppStore((s) => s.accounts);
  const session = useAppStore((s) => s.session);
  const toggleTask = useAppStore((s) => s.toggleOnboardingTask);
  const sendReminder = useAppStore((s) => s.sendOnboardingReminder);
  const sendWelcome = useAppStore((s) => s.sendWelcomeEmail);
  const saveTemplate = useAppStore((s) => s.saveOnboardingTemplate);
  const uploadDoc = useAppStore((s) => s.uploadOnboardingDocument);
  const signTask = useAppStore((s) => s.signOnboardingTask);
  const account = accounts.find((a) => a.id === session?.accountId);
  const role = account?.role || 'employee';
  const canManage = ['super_admin', 'hr_admin', 'recruiter'].includes(role);

  const [tab, setTab] = useState('active');
  const [selectedId, setSelectedId] = useState(records.find((r) => r.status === 'In Progress')?.id || records[0]?.id || '');
  const [tplOpen, setTplOpen] = useState(false);
  const [tplForm, setTplForm] = useState({ name: '', departmentId: 'all', employmentType: 'all', description: '' });
  const [sign, setSign] = useState<{ recId: string; taskId: string; title: string } | null>(null);
  const [signName, setSignName] = useState('');

  const selected = records.find((r) => r.id === selectedId) || records[0];
  const active = records.filter((r) => r.status !== 'Completed');
  const preboarding = records.filter((r) => r.status === 'Pre-boarding');
  const avg = records.length ? Math.round(records.reduce((a, r) => a + r.tasks.filter((t) => t.completed).length / Math.max(1, r.tasks.length), 0) / records.length * 100) : 0;

  const empOf = (r: OnboardingRecord) => employees.find((e) => e.id === r.employeeId);
  const progress = (r: OnboardingRecord) => r.tasks.length ? Math.round((r.tasks.filter((t) => t.completed).length / r.tasks.length) * 100) : 0;

  const onToggle = (r: OnboardingRecord, t: OnboardingTask) => {
    toggleTask(r.id, t.id);
    toast(t.completed ? `Reopened: ${t.title}` : `Completed: ${t.title}`, t.completed ? 'info' : 'success');
  };

  const createTemplate = () => {
    if (!tplForm.name.trim()) { toast('Template name is required.', 'error'); return; }
    const tpl: OnboardingTemplate = {
      id: uid('OT'), name: tplForm.name.trim(), departmentId: tplForm.departmentId, locationId: 'all', employmentType: tplForm.employmentType as OnboardingTemplate['employmentType'], description: tplForm.description || 'Custom onboarding checklist', active: true,
      tasks: [
        { id: uid('T'), title: 'Sign offer letter and appointment letter', category: 'Documents', ownerRole: 'New Hire', dueOffsetDays: -3, completed: false, requiresSignature: true, documentName: 'Appointment Letter' },
        { id: uid('T'), title: 'Submit identity and education documents', category: 'Documents', ownerRole: 'New Hire', dueOffsetDays: -2, completed: false },
        { id: uid('T'), title: 'Read and acknowledge company policies', category: 'Policy', ownerRole: 'New Hire', dueOffsetDays: 0, completed: false },
        { id: uid('T'), title: 'Provision laptop, email and system access', category: 'IT Setup', ownerRole: 'IT', dueOffsetDays: -1, completed: false },
        { id: uid('T'), title: 'Team introduction and buddy meeting', category: 'Buddy', ownerRole: 'Manager', dueOffsetDays: 1, completed: false },
        { id: uid('T'), title: 'Complete induction and POSH training', category: 'Training', ownerRole: 'New Hire', dueOffsetDays: 7, completed: false },
      ],
    };
    saveTemplate(tpl);
    toast(`Template "${tpl.name}" created with 6 default tasks.`, 'success');
    setTplOpen(false);
    setTplForm({ name: '', departmentId: 'all', employmentType: 'all', description: '' });
  };

  return (
    <div>
      <PageHeader eyebrow="Hire & grow" title="Onboarding" subtitle="Pre-boarding, document collection, e-signatures, task ownership and buddy support — so every new joiner is productive from day one."
        actions={<Button icon={Plus} onClick={() => setTplOpen(true)}>New template</Button>} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active onboardings" value={active.length} icon={UserPlus} hint={`${preboarding.length} still pre-boarding`} tone="brand" />
        <StatCard label="Average completion" value={`${avg}%`} icon={CheckCircle2} hint="Across all onboarding records" tone="success" />
        <StatCard label="Templates" value={templates.length} icon={ClipboardList} hint="Department and role specific checklists" tone="purple" />
        <StatCard label="New hires starting soon" value={preboarding.length} icon={Clock} hint="Joining in the next 30 days" tone="info" />
      </div>

      <Tabs className="mb-4" active={tab} onChange={setTab} tabs={[{ id: 'active', label: `Active onboarding (${active.length})` }, { id: 'preboarding', label: `Pre-boarding (${preboarding.length})` }, { id: 'templates', label: `Templates (${templates.length})` }]} />

      {(tab === 'active' || tab === 'preboarding') && (() => {
        const list = tab === 'active' ? active : preboarding;
        if (!list.length) return <EmptyState icon={UserPlus} title={tab === 'active' ? 'No active onboardings' : 'No one is pre-boarding'} description={tab === 'preboarding' ? 'Pre-boarding records appear here when an offer is accepted with a future joining date.' : 'Convert an accepted offer in Recruitment to start onboarding.'} />;
        const current = selected && list.some((r) => r.id === selected.id) ? selected : list[0];
        const emp = empOf(current);
        const pct = progress(current);
        const done = current.tasks.filter((t) => t.completed).length;
        return (
          <div className="grid gap-5 xl:grid-cols-3">
            <div className="space-y-3 xl:col-span-1">
              {list.map((r) => {
                const e = empOf(r);
                return (
                  <button key={r.id} onClick={() => setSelectedId(r.id)} className={cn('w-full rounded-2xl border bg-white p-4 text-left transition', current.id === r.id ? 'border-brand-300 shadow-md ring-4 ring-brand-50' : 'border-ink-200 hover:border-brand-200 hover:shadow-sm')}>
                    <div className="flex items-center gap-3">
                      <Avatar employee={e} size="md" />
                      <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-ink-900">{e ? fullName(e) : r.employeeId}</p><p className="truncate text-[11px] text-ink-500">{e?.designation} · joins {fmtDate(r.startDate)}</p></div>
                      <Badge tone={r.status === 'Pre-boarding' ? 'info' : 'warning'}>{r.status}</Badge>
                    </div>
                    <div className="mt-3 flex items-center gap-2"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${progress(r)}%` }} /></div><span className="text-[11px] font-bold text-ink-600">{progress(r)}%</span></div>
                  </button>
                );
              })}
            </div>

            <div className="xl:col-span-2">
              <Card className="overflow-hidden">
                <div className="border-b border-ink-100 p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-center gap-3.5">
                      <Avatar employee={emp} size="lg" />
                      <div><h3 className="font-display text-lg font-bold text-ink-900">{emp ? fullName(emp) : current.employeeId}</h3><p className="text-xs text-ink-500">{emp?.designation} · {departments.find((d) => d.id === emp?.departmentId)?.name} · {current.id}</p><p className="mt-1 text-[11px] text-ink-500">Start date {fmtDate(current.startDate)} · template {templates.find((t) => t.id === current.templateId)?.name || 'Custom'}{current.buddyId ? ` · buddy ${fullName(employees.find((e) => e.id === current.buddyId) || { firstName: '—', lastName: '' })}` : ''}</p></div>
                    </div>
                    <div className="text-right"><p className="font-display text-2xl font-bold text-brand-600">{pct}%</p><p className="text-[11px] text-ink-500">{done} / {current.tasks.length} tasks</p></div>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${pct}%` }} /></div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {canManage && <Button size="sm" icon={Mail} onClick={() => { sendWelcome(current.id); toast(`Welcome email sent to ${emp ? fullName(emp) : current.employeeId} (simulated).`, 'success'); }}>{current.welcomeSent ? 'Resend welcome email' : 'Send welcome email'}</Button>}
                    {canManage && <Button size="sm" variant="secondary" icon={Bell} onClick={() => { sendReminder(current.id); toast('Reminder sent to the new hire for pending tasks (simulated).', 'info'); }}>Send reminder</Button>}
                    {emp && <Button size="sm" variant="secondary" icon={Users} onClick={() => (window.location.hash = `#/employees?focus=${emp.id}`)}>View employee</Button>}
                  </div>
                </div>
                <div className="divide-y divide-ink-100">
                  {current.tasks.map((t) => (
                    <div key={t.id} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center">
                      <button onClick={() => onToggle(current, t)} className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold transition', t.completed ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-ink-300 bg-white hover:border-brand-400')} aria-label={t.completed ? 'Mark incomplete' : 'Mark complete'}>{t.completed ? '✓' : ''}</button>
                      <div className="min-w-0 flex-1">
                        <p className={cn('text-xs font-semibold', t.completed ? 'text-ink-400 line-through' : 'text-ink-800')}>{t.title}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-ink-500">
                          <span className={cn('rounded-md px-1.5 py-0.5 text-[10px] font-semibold', CLASS_COLORS[t.category])}>{t.category}</span>
                          <span>Owner: {t.ownerRole}</span><span>Due: {fmtDate(addDays(current.startDate, t.dueOffsetDays))}</span>
                          {t.completedAt && <span>Done: {fmtDate(t.completedAt)}</span>}
                        </p>
                      </div>
                      {t.requiresSignature && <Badge tone={t.signedBy ? 'success' : 'warning'}><FileSignature className="h-3 w-3" /> {t.signedBy ? `Signed by ${t.signedBy}` : 'Needs e-sign'}</Badge>}
                      {t.category === 'Documents' && <Button size="xs" variant="secondary" icon={Upload} onClick={() => { uploadDoc(current.id, t.documentName || `${emp?.firstName || 'Employee'}_${t.title}.pdf`); toast('Sample document uploaded to onboarding record.', 'success'); }}>Upload</Button>}
                      {t.requiresSignature && !t.signedBy && <Button size="xs" variant="secondary" icon={FileSignature} onClick={() => { setSign({ recId: current.id, taskId: t.id, title: t.title }); setSignName(emp ? fullName(emp) : ''); }}>E-sign</Button>}
                    </div>
                  ))}
                </div>
                {current.documentsUploaded.length > 0 && <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 bg-emerald-50/50 px-5 py-3 text-[11px] text-emerald-800"><CheckCircle2 className="h-3.5 w-3.5" /><span className="font-semibold">Documents received:</span>{current.documentsUploaded.map((d, i) => <span key={i} className="rounded-md bg-white px-2 py-0.5 font-medium">{d}</span>)}</div>}
              </Card>
            </div>
          </div>
        );
      })()}

      {tab === 'templates' && (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {templates.map((t) => (
            <Card key={t.id} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-2"><div><h3 className="font-display text-base font-bold text-ink-900">{t.name}</h3><p className="mt-0.5 text-[11px] text-ink-500">{departments.find((d) => d.id === t.departmentId)?.name || 'All departments'} · {t.employmentType}</p></div><Badge tone={t.active ? 'success' : 'neutral'}>{t.active ? 'Active' : 'Inactive'}</Badge></div>
              <p className="mt-2 text-xs leading-relaxed text-ink-600">{t.description}</p>
              <div className="mt-4 flex-1 space-y-2">
                {t.tasks.slice(0, 8).map((task) => (
                  <div key={task.id} className="flex items-start gap-2 text-[11px]"><span className={cn('mt-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold', CLASS_COLORS[task.category])}>{task.category}</span><span className="flex-1 text-ink-700">{task.title}</span><span className="text-ink-400">{task.ownerRole}</span></div>
                ))}
                {t.tasks.length > 8 && <p className="text-[11px] text-ink-400">+{t.tasks.length - 8} more tasks</p>}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-ink-100 pt-3 text-[11px] text-ink-500"><span>{t.tasks.length} tasks · {t.tasks.filter((x) => x.requiresSignature).length} e-sign</span><span>{records.filter((r) => r.templateId === t.id).length} assigned</span></div>
            </Card>
          ))}
          <button onClick={() => setTplOpen(true)} className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ink-200 p-6 text-ink-500 transition hover:border-brand-300 hover:bg-brand-50/30 hover:text-brand-600"><Plus className="h-6 w-6" /><span className="text-sm font-semibold">Create onboarding template</span><span className="text-[11px]">Department, location and employment-type aware</span></button>
        </div>
      )}

      <Modal open={tplOpen} onClose={() => setTplOpen(false)} title="New onboarding template" description="Templates auto-assign the right checklist based on department, location and employment type when a candidate is converted." size="lg"
        footer={<><Button variant="secondary" onClick={() => setTplOpen(false)}>Cancel</Button><Button icon={Plus} onClick={createTemplate}>Create template</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Template name" required className="sm:col-span-2"><Input value={tplForm.name} onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })} placeholder="e.g. Product & Design Onboarding" /></Field>
          <Field label="Department"><Select value={tplForm.departmentId} onChange={(e) => setTplForm({ ...tplForm, departmentId: e.target.value })}><option value="all">All departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
          <Field label="Employment type"><Select value={tplForm.employmentType} onChange={(e) => setTplForm({ ...tplForm, employmentType: e.target.value })}>{['all', 'Full-time', 'Part-time', 'Contract', 'Intern'].map((x) => <option key={x} value={x}>{x === 'all' ? 'All types' : x}</option>)}</Select></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea className="min-h-[70px]" value={tplForm.description} onChange={(e) => setTplForm({ ...tplForm, description: e.target.value })} placeholder="What is this checklist for?" /></Field>
        </div>
        <InfoBanner tone="info" className="mt-4" icon={Sparkles}>A new template starts with 6 best-practice tasks: appointment letter e-sign, documents, policy acknowledgement, IT setup, buddy meeting and induction training.</InfoBanner>
      </Modal>

      <Modal open={!!sign} onClose={() => setSign(null)} title="E-sign onboarding task" description={sign?.title} size="md"
        footer={<><Button variant="secondary" onClick={() => setSign(null)}>Cancel</Button><Button icon={FileSignature} onClick={() => { if (!sign) return; if (!signName.trim()) { toast('Enter the signer name.', 'error'); return; } signTask(sign.recId, sign.taskId, signName.trim()); toast('E-signature recorded.', 'success'); setSign(null); }}>Sign</Button></>}>
        <InfoBanner tone="brand" title="Electronic signature">Your typed name, the timestamp and audit entry form the electronic signature for this onboarding document.</InfoBanner>
        <Field label="Full name" required className="mt-4"><Input value={signName} onChange={(e) => setSignName(e.target.value)} /></Field>
        <div className="mt-4 rounded-xl border border-ink-200 bg-ink-50/50 p-4 font-serif text-2xl italic text-ink-800">{signName || 'Signature'}</div>
      </Modal>
    </div>
  );
}
