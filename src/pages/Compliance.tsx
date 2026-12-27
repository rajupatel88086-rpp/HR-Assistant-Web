import { useState } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, ChevronDown, Download, FileText, Plus, PlusCircle, Scale, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useAppStore } from '../store';
import type { ComplianceItem, GrievanceCase } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, Select, StatCard, Tabs, Textarea, Toggle, toast } from '../components/ui';
import { letterPDF } from '../lib/exports';
import { cn, fmtDate, fullName, todayISO, uid } from '../lib/utils';

const CASE_TONE: Record<GrievanceCase['status'], 'warning' | 'info' | 'success' | 'neutral'> = { Open: 'warning', Investigating: 'info', Resolved: 'success', Closed: 'neutral' };

export default function Compliance() {
  const items = useAppStore((s) => s.complianceItems);
  const cases = useAppStore((s) => s.grievanceCases);
  const consents = useAppStore((s) => s.consents);
  const policies = useAppStore((s) => s.policies);
  const employees = useAppStore((s) => s.employees);
  const accounts = useAppStore((s) => s.accounts);
  const session = useAppStore((s) => s.session);
  const settings = useAppStore((s) => s.settings);
  const addItem = useAppStore((s) => s.addComplianceItem);
  const completeItem = useAppStore((s) => s.markComplianceCompleted);
  const createCase = useAppStore((s) => s.createGrievanceCase);
  const updateCase = useAppStore((s) => s.updateCaseStatus);
  const updateConsent = useAppStore((s) => s.updateConsent);
  const processData = useAppStore((s) => s.processDataRequest);
  const account = accounts.find((a) => a.id === session?.accountId);
  const role = account?.role || 'employee';
  const isHr = ['super_admin', 'hr_admin'].includes(role);
  const isViewer = ['auditor', 'executive'].includes(role);
  const readOnly = isViewer || role === 'payroll_officer';

  const [tab, setTab] = useState('calendar');
  const [itemOpen, setItemOpen] = useState(false);
  const [itemForm, setItemForm] = useState({ title: '', category: 'Statutory' as ComplianceItem['category'], dueDate: todayISO(), ownerId: '', recurrence: 'Annual' as ComplianceItem['recurrence'], notes: '' });
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseForm, setCaseForm] = useState({ type: 'POSH' as GrievanceCase['type'], title: '', description: '', severity: 'Medium' as GrievanceCase['severity'], anonymous: false });
  const [caseDetail, setCaseDetail] = useState<string | null>(null);
  const [statusForm, setStatusForm] = useState({ status: 'Investigating' as GrievanceCase['status'], note: '', resolution: '' });
  const [searchCase, setSearchCase] = useState('');

  const activeCases = cases.filter((c) => ['Open', 'Investigating'].includes(c.status));
  const overdue = items.filter((i) => i.status === 'Overdue' || (i.status !== 'Completed' && i.dueDate < todayISO()));
  const dueSoon = items.filter((i) => i.status === 'Due Soon' || (i.status !== 'Completed' && i.dueDate >= todayISO() && i.dueDate <= todayISO().slice(0, 4) + '-12-31' && Math.ceil((new Date(i.dueDate).getTime() - Date.now()) / 86400000) <= 30));
  const erasure = consents.filter((c) => c.erasureRequested === 'Pending');
  const correction = consents.filter((c) => c.correctionRequested);
  const ackPolicies = policies.filter((p) => p.requiresAck);

  const submitItem = () => {
    if (!itemForm.title.trim() || !itemForm.ownerId) { toast('Enter a title and choose an owner.', 'error'); return; }
    const res = addItem({ ...itemForm, title: itemForm.title.trim() });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) { setItemOpen(false); setItemForm({ title: '', category: 'Statutory', dueDate: todayISO(), ownerId: '', recurrence: 'Annual', notes: '' }); }
  };
  const submitCase = () => {
    if (!caseForm.title.trim() || !caseForm.description.trim()) { toast('Add a title and description. Details stay restricted to the assigned investigator.', 'error'); return; }
    const res = createCase(caseForm);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) { setCaseOpen(false); setCaseForm({ type: 'POSH', title: '', description: '', severity: 'Medium', anonymous: false }); if (res.id) setCaseDetail(res.id); }
  };
  const saveCaseStatus = (c: GrievanceCase) => {
    if (!statusForm.note.trim()) { toast('Add a case note for the timeline.', 'error'); return; }
    const res = updateCase(c.id, statusForm.status, statusForm.note.trim(), statusForm.resolution.trim() || undefined);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) { setStatusForm({ status: statusForm.status, note: '', resolution: '' }); }
  };

  const downloadTemplate = (name: string) => {
    letterPDF({ filename: `${name.replace(/\s+/g, '_').toLowerCase()}_template.pdf`, title: `${name} — Template`, refNo: `NOVA/LEGAL/${new Date().getFullYear()}/TPL`, date: todayISO(), recipientName: '[Employee Name]', recipientLines: ['[Designation]', '[Department]', '[Location]'], subject: `${name} under applicable Indian labour law`, paragraphs: [`This template is provided for guidance. Customise the clauses with your legal advisor before issuing.`, `1. Parties: This document is issued by ${settings.companyName} (CIN/UIN: ${settings.companyTaxId}) to the employee named above.`, `2. Purpose: ${name} — to be used in accordance with the applicable statute, including the Factories Act 1948, Shops & Establishments Act, Payment of Wages Act 1936, POSH Act 2013 or Code on Wages 2019 as relevant.`, `3. Record keeping: Maintain a signed copy in the employee's personnel file and in NovaHR Documents for the statutory retention period.`, `[Add specific clauses, schedule and signatures as advised by counsel.]`], closing: `For ${settings.companyName}`, signatoryName: 'Authorised Signatory', signatoryTitle: 'Human Resources', company: settings.companyName });
    toast(`${name} template PDF downloaded.`, 'success');
  };

  return (
    <div>
      <PageHeader eyebrow="Insights" title="Compliance & governance" subtitle="Statutory calendars, policy acknowledgements, POSH / whistleblower case management, consent and data-retention controls and labour-law templates."
        actions={!readOnly ? <Button icon={Plus} onClick={() => setTab('calendar')}>Add compliance task</Button> : <Badge tone="info">Read-only access</Badge>} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Overdue compliance items" value={overdue.length} icon={AlertTriangle} hint={`${dueSoon.length} due in the next 30 days`} tone={overdue.length ? 'danger' : 'success'} />
        <StatCard label="Active restricted cases" value={activeCases.length} icon={ShieldAlert} hint={`${cases.length} total · POSH, whistleblower, grievance`} tone={activeCases.length ? 'warning' : 'success'} />
        <StatCard label="Pending data requests" value={erasure.length + correction.length} icon={ShieldCheck} hint={`${erasure.length} erasure · ${correction.length} correction`} tone={erasure.length + correction.length ? 'warning' : 'success'} />
        <StatCard label="Policy ack completion" value={`${ackPolicies.length ? Math.round(ackPolicies.reduce((a, p) => a + p.ackedBy.length / Math.max(1, employees.length), 0) / ackPolicies.length * 100) : 0}%`} icon={CheckCircle2} hint={`${ackPolicies.length} policies need acknowledgement`} tone="brand" />
      </div>

      {overdue.length > 0 && <InfoBanner tone="danger" icon={AlertTriangle} className="mb-5" title={`${overdue.length} compliance item${overdue.length === 1 ? '' : 's'} overdue`}>{overdue.slice(0, 3).map((i) => `${i.title} (${fmtDate(i.dueDate)})`).join(' · ')}. Review the compliance calendar and close or reschedule them.</InfoBanner>}

      <Tabs className="mb-5" active={tab} onChange={setTab} tabs={[{ id: 'calendar', label: 'Compliance calendar' }, { id: 'acks', label: 'Policy acknowledgements' }, { id: 'cases', label: `Restricted cases (${activeCases.length})` }, { id: 'consent', label: 'Consent & data rights' }, { id: 'templates', label: 'Labour-law templates' }]} />

      {tab === 'calendar' && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 p-4"><div><h3 className="text-sm font-bold text-ink-900">Statutory & compliance calendar</h3><p className="text-[11px] text-ink-500">PF, ESI, TDS, GST, POSH, licences, returns, audits and contract renewals with owners and recurrence.</p></div>{!readOnly && <Button size="sm" icon={Plus} onClick={() => setItemOpen(true)}>Add item</Button>}</div>
          {!items.length ? <EmptyState icon={ShieldCheck} title="No compliance items" description="Add statutory returns and renewals to track them here." /> : (
            <div className="overflow-x-auto"><table className="table-base min-w-[900px]"><thead><tr><th>Compliance item</th><th>Category</th><th>Due date</th><th>Owner</th><th>Recurrence</th><th>Status</th><th className="text-right">Action</th></tr></thead><tbody>
              {items.slice().sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map((i) => { const owner = employees.find((e) => e.id === i.ownerId); const isOver = i.status !== 'Completed' && i.dueDate < todayISO(); const days = Math.ceil((new Date(i.dueDate + 'T00:00:00').getTime() - new Date(todayISO() + 'T00:00:00').getTime()) / 86400000); return (
                <tr key={i.id}><td><p className="text-xs font-semibold text-ink-800">{i.title}</p><p className="max-w-[280px] text-[11px] text-ink-500">{i.notes}</p></td><td><Badge tone="neutral">{i.category}</Badge></td><td><p className="text-xs font-medium text-ink-700">{fmtDate(i.dueDate)}</p>{i.status !== 'Completed' && <p className={cn('text-[10px] font-semibold', isOver ? 'text-rose-600' : days <= 30 ? 'text-amber-600' : 'text-ink-400')}>{isOver ? `Overdue by ${Math.abs(days)} days` : days === 0 ? 'Due today' : `In ${days} days`}</p>}</td><td className="text-xs text-ink-600">{owner ? fullName(owner) : i.ownerId}</td><td className="text-xs text-ink-500">{i.recurrence}</td><td><Badge tone={i.status === 'Completed' ? 'success' : isOver ? 'danger' : i.status === 'Due Soon' ? 'warning' : 'info'}>{i.status === 'Completed' ? 'Completed' : isOver ? 'Overdue' : i.status}</Badge></td>
                  <td className="text-right">{i.status !== 'Completed' && !readOnly && <Button size="xs" onClick={() => { completeItem(i.id); toast(`${i.title} marked completed.`, 'success'); }}>Mark complete</Button>}</td></tr>
              ); })}
            </tbody></table></div>
          )}
        </Card>
      )}

      {tab === 'acks' && (
        <div className="space-y-4">
          {!ackPolicies.length ? <EmptyState icon={BookOpen} title="No policies require acknowledgement" description="Publish a policy with mandatory acknowledgement in Announcements." /> : ackPolicies.map((p) => { const pct = Math.round((p.ackedBy.length / Math.max(1, employees.length)) * 100); const pending = employees.filter((e) => e.status !== 'Terminated' && !p.ackedBy.includes(e.id)); return (
            <Card key={p.id} className="p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h3 className="font-display text-base font-bold text-ink-900">{p.title} <span className="text-xs font-medium text-ink-400">v{p.version}</span></h3><p className="mt-0.5 text-[11px] text-ink-500">{p.category} · effective {fmtDate(p.effectiveDate)} · {p.ackedBy.length} of {employees.length} acknowledged ({pct}%)</p></div><Badge tone={pct === 100 ? 'success' : pct >= 80 ? 'info' : 'warning'}>{pct}% complete</Badge></div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink-100"><div className={cn('h-full rounded-full', pct === 100 ? 'bg-emerald-500' : 'bg-brand-500')} style={{ width: `${pct}%` }} /></div>
              {pending.length > 0 && <div className="mt-3"><p className="mb-1.5 text-[11px] font-semibold text-ink-500">Pending acknowledgement ({pending.length})</p><div className="flex flex-wrap gap-1.5">{pending.slice(0, 20).map((e) => <span key={e.id} className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-medium text-amber-800"><Avatar employee={e} size="xs" className="!h-4 !w-4 !text-[8px]" />{fullName(e)}</span>)}{pending.length > 20 && <span className="text-[10px] text-ink-400">+{pending.length - 20} more</span>}</div></div>}
            </Card>
          ); })}
        </div>
      )}

      {tab === 'cases' && (
        <div className="grid gap-5 xl:grid-cols-5">
          <div className="space-y-3 xl:col-span-2">
            <div className="flex gap-2">{!readOnly || isHr ? <Button size="sm" icon={PlusCircle} onClick={() => setCaseOpen(true)}>Create restricted case</Button> : null}<Input value={searchCase} onChange={(e) => setSearchCase(e.target.value)} placeholder="Search cases..." className="h-9 py-0 text-xs" /></div>
            {cases.filter((c) => !searchCase.trim() || `${c.id} ${c.title} ${c.type}`.toLowerCase().includes(searchCase.toLowerCase())).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((c) => (
              <button key={c.id} onClick={() => { setCaseDetail(c.id); setStatusForm({ status: c.status === 'Open' ? 'Investigating' : c.status, note: '', resolution: c.resolution || '' }); }} className={cn('w-full rounded-2xl border bg-white p-4 text-left transition', caseDetail === c.id ? 'border-brand-300 shadow-md ring-4 ring-brand-50' : 'border-ink-200 hover:border-brand-200')}>
                <div className="flex items-start justify-between gap-2"><div className="flex flex-wrap items-center gap-1.5"><Badge tone={c.type === 'POSH' ? 'danger' : c.type === 'Whistleblower' ? 'warning' : 'info'}>{c.type}</Badge><span className="text-[10px] font-bold text-ink-400">{c.id}</span></div><Badge tone={CASE_TONE[c.status]}>{c.status}</Badge></div>
                <p className="mt-2 text-xs font-bold text-ink-900">{c.title}</p>
                <p className="mt-1 text-[11px] text-ink-500">Severity {c.severity} · updated {fmtDate(c.updatedAt)} · {c.anonymous ? 'Anonymous reporter' : 'Identified reporter'}</p>
              </button>
            ))}
            {!cases.length && <EmptyState icon={ShieldAlert} title="No restricted cases" description="POSH, whistleblower and sensitive grievance cases are tracked here with strict access control." />}
          </div>

          <div className="xl:col-span-3">
            {(() => { const c = cases.find((x) => x.id === caseDetail); if (!c) return <Card className="p-8 text-center"><span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600"><ShieldAlert className="h-6 w-6" /></span><h3 className="font-display text-base font-bold text-ink-900">Select a case to view the restricted timeline</h3><p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-500">Access is limited to HR Admin, Super Admin, Auditor and Executive. Reporter identity is hidden on anonymous cases and never shown in lists.</p></Card>;
              const assignee = employees.find((e) => e.id === c.assignedTo); const reporter = c.reporterId ? employees.find((e) => e.id === c.reporterId) : null; const canEdit = !readOnly && ['Open', 'Investigating'].includes(c.status);
              return (
                <Card className="overflow-hidden">
                  <div className="border-b border-ink-100 p-5">
                    <div className="flex flex-wrap items-center gap-2"><Badge tone={c.type === 'POSH' ? 'danger' : c.type === 'Whistleblower' ? 'warning' : 'info'}>{c.type}</Badge><Badge tone={CASE_TONE[c.status]}>{c.status}</Badge><Badge tone={c.severity === 'Critical' || c.severity === 'High' ? 'danger' : c.severity === 'Medium' ? 'warning' : 'neutral'}>{c.severity} severity</Badge>{c.anonymous && <Badge tone="neutral">Anonymous</Badge>}</div>
                    <h3 className="mt-2 font-display text-lg font-bold text-ink-900">{c.title}</h3>
                    <p className="mt-1 text-[11px] text-ink-500">{c.id} · opened {fmtDate(c.createdAt)} · assigned to {assignee ? fullName(assignee) : c.assignedTo} · {c.anonymous ? 'Reporter: anonymous' : reporter ? `Reporter: ${fullName(reporter)}` : 'Reporter: —'}</p>
                    <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-700">{c.description}</p>
                  </div>
                  <div className="border-b border-ink-100 p-5">
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-ink-400">Investigation timeline</h4>
                    <ol className="relative ml-2 space-y-4 border-l border-ink-200 pl-5">
                      {c.timeline.map((t, i) => <li key={i}><span className="absolute -left-[5px] mt-1 h-2.5 w-2.5 rounded-full bg-brand-500" /><p className="text-xs font-semibold text-ink-800">{t.note}</p><p className="text-[11px] text-ink-500">{t.by} · {fmtDate(t.date)}</p></li>)}
                    </ol>
                    {c.resolution && <div className="mt-4 rounded-xl bg-emerald-50 p-3.5 text-xs text-emerald-900"><b>Resolution:</b> {c.resolution}</div>}
                  </div>
                  {canEdit ? (
                    <div className="p-5">
                      <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-ink-400">Update case</h4>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="New status"><Select value={statusForm.status} onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value as GrievanceCase['status'] })}>{['Open', 'Investigating', 'Resolved', 'Closed'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
                        <Field label="Resolution summary (required to resolve)"><Input value={statusForm.resolution} onChange={(e) => setStatusForm({ ...statusForm, resolution: e.target.value })} placeholder="Outcome / action taken" /></Field>
                        <Field label="Timeline note" required className="sm:col-span-2"><Textarea className="min-h-[70px]" value={statusForm.note} onChange={(e) => setStatusForm({ ...statusForm, note: e.target.value })} placeholder="Add what was discussed, evidence collected or next steps..." /></Field>
                      </div>
                      <Button className="mt-3" size="sm" icon={ShieldCheck} onClick={() => saveCaseStatus(c)}>Add update to case</Button>
                    </div>
                  ) : <p className="p-5 text-[11px] text-ink-500">{readOnly ? 'Read-only role: case updates are restricted to HR Admin and Super Admin.' : 'This case is closed and cannot be edited.'}</p>}
                </Card>
              );
            })()}
          </div>
        </div>
      )}

      {tab === 'consent' && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Consent records" value={consents.length} icon={ShieldCheck} hint={`${consents.filter((c) => c.analytics).length} allow analytics`} tone="brand" />
            <StatCard label="Data erasure requests" value={consents.filter((c) => c.erasureRequested && c.erasureRequested !== 'None').length} icon={ShieldCheck} hint={`${erasure.length} pending action`} tone={erasure.length ? 'warning' : 'success'} />
            <StatCard label="Correction requests" value={correction.length} icon={FileText} hint="Pending HR review" tone={correction.length ? 'warning' : 'success'} />
            <StatCard label="Statutory retention" value="8 years" icon={Scale} hint="Payroll, tax and PF records" tone="info" />
          </div>
          {(erasure.length > 0 || correction.length > 0) && isHr && (
            <Card className="border-amber-200 bg-amber-50/40 p-4">
              <p className="text-sm font-bold text-amber-900">Data subject requests awaiting processing</p>
              <div className="mt-3 space-y-2">
                {erasure.map((c) => { const e = employees.find((x) => x.id === c.employeeId); return <div key={c.employeeId + '-er'} className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-white px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-ink-700"><b>{e ? fullName(e) : c.employeeId}</b> requested erasure of personal data (requested {fmtDate(c.updatedAt)}). Statutory records like payroll must be retained — anonymise non-mandatory fields.</p><Button size="xs" onClick={() => { processData(c.employeeId, 'erasure'); toast('Erasure processed: optional personal fields anonymised; statutory records retained.', 'success'); }}>Process erasure</Button></div>; })}
                {correction.map((c) => { const e = employees.find((x) => x.id === c.employeeId); return <div key={c.employeeId + '-cor'} className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-white px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-ink-700"><b>{e ? fullName(e) : c.employeeId}</b> requested correction of personal data (requested {fmtDate(c.updatedAt)}).</p><Button size="xs" onClick={() => { processData(c.employeeId, 'correction'); toast('Correction request marked processed. Personal details can be updated from the employee profile.', 'success'); }}>Mark processed</Button></div>; })}
              </div>
            </Card>
          )}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 p-4"><div><h3 className="text-sm font-bold text-ink-900">Privacy consent register</h3><p className="text-[11px] text-ink-500">Essential and payroll processing are required for employment. Analytics and marketing consent is optional and can be withdrawn by the employee in My Workspace → Preferences.</p></div><Badge tone="neutral">{consents.length} employees</Badge></div>
            <div className="max-h-[420px] overflow-auto"><table className="table-base min-w-[760px]"><thead className="sticky top-0 z-10 bg-white"><tr><th>Employee</th><th>Essential</th><th>Payroll</th><th>Analytics</th><th>Marketing</th><th>Data rights</th><th className="text-right">HR action</th></tr></thead><tbody>
              {consents.map((c) => { const e = employees.find((x) => x.id === c.employeeId); return (
                <tr key={c.employeeId}><td><div className="flex items-center gap-2"><Avatar employee={e} size="xs" /><span className="text-xs font-semibold text-ink-800">{e ? fullName(e) : c.employeeId}</span></div></td>
                  <td><Badge tone="success">Required</Badge></td><td><Badge tone={c.payroll ? 'success' : 'neutral'}>{c.payroll ? 'Yes' : 'No'}</Badge></td>
                  <td><Toggle checked={c.analytics} disabled={readOnly} onChange={(v) => { updateConsent(c.employeeId, { analytics: v }); toast('Consent updated on behalf of employee (audit-logged).', 'success'); }} /></td>
                  <td><Toggle checked={c.marketing} disabled={readOnly} onChange={(v) => { updateConsent(c.employeeId, { marketing: v }); toast('Consent updated on behalf of employee (audit-logged).', 'success'); }} /></td>
                  <td className="text-xs text-ink-600">{c.erasureRequested && c.erasureRequested !== 'None' ? <Badge tone={c.erasureRequested === 'Completed' ? 'success' : 'warning'}>Erasure: {c.erasureRequested}</Badge> : c.correctionRequested ? <Badge tone="warning">Correction pending</Badge> : <span className="text-ink-400">None</span>}</td>
                  <td className="text-right">{isHr && c.erasureRequested === 'Pending' ? <Button size="xs" onClick={() => { processData(c.employeeId, 'erasure'); toast('Erasure request processed.', 'success'); }}>Process erasure</Button> : isHr && c.correctionRequested ? <Button size="xs" variant="secondary" onClick={() => { processData(c.employeeId, 'correction'); toast('Correction request processed.', 'success'); }}>Process correction</Button> : <span className="text-[11px] text-ink-400">—</span>}</td></tr>
              ); })}
            </tbody></table></div>
          </Card>
          <Card className="p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink-900"><Scale className="h-4 w-4 text-ink-400" /> Data retention schedule (demo policy)</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {([['Payroll & tax records', '8 years after end of financial year', 'Income Tax Act, Companies Act'], ['PF & gratuity records', 'Until settlement + 8 years', 'EPF Act, Payment of Gratuity Act'], ['Identity & education documents', 'Employment + 3 years', 'Internal policy'], ['CCTV & access logs', '90 days', 'Internal policy / DPDP Act 2023'], ['Recruitment records', '1 year after hiring decision', 'Internal policy'], ['POSH case files', '10 years', 'POSH Act 2013'], ['Attendance & leave records', '3 years', 'Shops & Establishments Act'], ['Consent register', 'Life of processing + 3 years', 'DPDP Act 2023']] as [string, string, string][]).map(([what, period, basis]) => (
                <div key={what} className="rounded-xl border border-ink-100 p-3.5"><p className="text-xs font-bold text-ink-800">{what}</p><p className="mt-1 text-xs font-semibold text-brand-600">{period}</p><p className="mt-0.5 text-[11px] text-ink-500">{basis}</p></div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'templates' && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {([['Appointment Letter', 'Offer terms, joining date, CTC structure, probation, termination clause and acceptance.', 'Indian Contract Act 1872'], ['Experience Certificate', 'Tenure confirmation, designation, conduct summary and relieving status.', 'Shops & Establishments Act'], ['Relieving Letter', 'Acceptance of resignation and confirmation of last working day.', 'Shops & Establishments Act'], ['Show Cause Notice', 'Disciplinary notice for misconduct with response timeline.', 'Industrial Employment (Standing Orders) Act 1946'], ['POSH Declaration', 'Annual policy declaration and internal committee details.', 'POSH Act 2013'], ['Gratuity Nomination', 'Employee nomination for gratuity payable under the Act.', 'Payment of Gratuity Act 1972']] as [string, string, string][]).map(([name, desc, law]) => (
            <Card key={name} className="flex flex-col p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><FileText className="h-5 w-5" /></span>
              <h3 className="mt-3 font-display text-base font-bold text-ink-900">{name}</h3>
              <p className="mt-1 flex-1 text-xs leading-relaxed text-ink-600">{desc}</p>
              <p className="mt-3 text-[11px] font-medium text-ink-400">Reference: {law}</p>
              <Button size="sm" variant="secondary" icon={Download} className="mt-3 w-full" onClick={() => downloadTemplate(name)}>Download template PDF</Button>
            </Card>
          ))}
        </div>
      )}

      <Modal open={itemOpen} onClose={() => setItemOpen(false)} title="Add compliance item" description="Track a statutory due date, licence renewal or contract obligation with an accountable owner." size="lg" footer={<><Button variant="secondary" onClick={() => setItemOpen(false)}>Cancel</Button><Button icon={Plus} onClick={submitItem}>Add to calendar</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" required className="sm:col-span-2"><Input value={itemForm.title} onChange={(e) => setItemForm({ ...itemForm, title: e.target.value })} placeholder="e.g. GST GSTR-3B filing" /></Field>
          <Field label="Category"><Select value={itemForm.category} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value as ComplianceItem['category'] })}>{['Statutory', 'License', 'Contract', 'Policy'].map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Recurrence"><Select value={itemForm.recurrence} onChange={(e) => setItemForm({ ...itemForm, recurrence: e.target.value as ComplianceItem['recurrence'] })}>{['Monthly', 'Quarterly', 'Annual', 'One-time'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
          <Field label="Due date" required><Input type="date" value={itemForm.dueDate} onChange={(e) => setItemForm({ ...itemForm, dueDate: e.target.value })} /></Field>
          <Field label="Owner" required><Select value={itemForm.ownerId} onChange={(e) => setItemForm({ ...itemForm, ownerId: e.target.value })}><option value="">Select owner</option>{employees.filter((e) => e.status !== 'Terminated').map((e) => <option key={e.id} value={e.id}>{fullName(e)} — {e.designation}</option>)}</Select></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea className="min-h-[70px]" value={itemForm.notes} onChange={(e) => setItemForm({ ...itemForm, notes: e.target.value })} placeholder="Filing portal, documents required, penalty risk..." /></Field>
        </div>
      </Modal>

      <Modal open={caseOpen} onClose={() => setCaseOpen(false)} title="Create restricted case" description="For POSH complaints, whistleblower disclosures or sensitive grievances. Access is restricted to the assigned investigator, HR Admin, Super Admin, Auditor and Executive. Do not include unnecessary personal data." size="lg" footer={<><Button variant="secondary" onClick={() => setCaseOpen(false)}>Cancel</Button><Button icon={ShieldAlert} onClick={submitCase}>Create confidential case</Button></>}>
        <InfoBanner tone="danger" title="Restricted handling">Every view and change to a case is audit-logged. For POSH complaints, the Internal Committee must be constituted and the inquiry completed within 90 days as per the POSH Act 2013.</InfoBanner>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Case type" required><Select value={caseForm.type} onChange={(e) => setCaseForm({ ...caseForm, type: e.target.value as GrievanceCase['type'] })}>{['POSH', 'Whistleblower', 'Grievance'].map((t) => <option key={t}>{t}</option>)}</Select></Field>
          <Field label="Severity" required><Select value={caseForm.severity} onChange={(e) => setCaseForm({ ...caseForm, severity: e.target.value as GrievanceCase['severity'] })}>{['Low', 'Medium', 'High', 'Critical'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
          <Field label="Title" required className="sm:col-span-2"><Input value={caseForm.title} onChange={(e) => setCaseForm({ ...caseForm, title: e.target.value })} placeholder="Short neutral summary (do not include names if anonymous)" /></Field>
          <Field label="Incident details" required className="sm:col-span-2"><Textarea className="min-h-[120px]" value={caseForm.description} onChange={(e) => setCaseForm({ ...caseForm, description: e.target.value })} placeholder="What happened, when, where, who was involved or witnessed it, and any immediate action needed." /></Field>
          <div className="sm:col-span-2"><Toggle checked={caseForm.anonymous} onChange={(v) => setCaseForm({ ...caseForm, anonymous: v })} label="Anonymous report" description="Reporter identity is not recorded anywhere. Only enable if the reporter has not shared their identity." /></div>
        </div>
      </Modal>
    </div>
  );
}
