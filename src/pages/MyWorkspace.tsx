import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Bell, CalendarDays, Download, FileText, Globe, Landmark, Pencil, ShieldCheck, Sparkles, Upload, UserCircle, Wallet } from 'lucide-react';
import { useAppStore } from '../store';
import type { Employee } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, Field, InfoBanner, Input, KeyValue, Modal, PageHeader, Select, StatCard, Tabs, Textarea, Toggle, toast } from '../components/ui';
import { ROLE_LABELS } from '../lib/permissions';
import { exportTablePDF, payslipPDF } from '../lib/exports';
import { fmtDate, fullName, inr, maskAccount, todayISO } from '../lib/utils';

interface ProfileForm {
  phone: string; personalEmail: string; address: string; city: string; state: string; pincode: string; emergencyName: string; emergencyRelation: string; emergencyPhone: string; bankName: string; bankAccount: string; bankIfsc: string;
}

export default function MyWorkspace() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const employees = useAppStore((s) => s.employees);
  const departments = useAppStore((s) => s.departments);
  const locations = useAppStore((s) => s.locations);
  const accounts = useAppStore((s) => s.accounts);
  const session = useAppStore((s) => s.session);
  const documents = useAppStore((s) => s.documents);
  const leaveBalances = useAppStore((s) => s.leaveBalances);
  const leaveTypes = useAppStore((s) => s.leaveTypes);
  const leaveRequests = useAppStore((s) => s.leaveRequests);
  const payrollRuns = useAppStore((s) => s.payrollRuns);
  const onboardingRecords = useAppStore((s) => s.onboardingRecords);
  const holidays = useAppStore((s) => s.holidays);
  const consents = useAppStore((s) => s.consents);
  const settings = useAppStore((s) => s.settings);
  const language = useAppStore((s) => s.language);
  const requestProfileUpdate = useAppStore((s) => s.requestProfileUpdate);
  const toggleOnboardingTask = useAppStore((s) => s.toggleOnboardingTask);
  const signOnboardingTask = useAppStore((s) => s.signOnboardingTask);
  const uploadOnboardingDocument = useAppStore((s) => s.uploadOnboardingDocument);
  const updateAccountPrefs = useAppStore((s) => s.updateAccountPrefs);
  const updateConsent = useAppStore((s) => s.updateConsent);
  const requestDataAction = useAppStore((s) => s.requestDataAction);
  const setLanguage = useAppStore((s) => s.setLanguage);

  const account = accounts.find((a) => a.id === session?.accountId);
  const me = employees.find((e) => e.id === account?.employeeId);
  const [tab, setTab] = useState(params.get('tab') || 'overview');
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [signTask, setSignTask] = useState<{ recordId: string; taskId: string; title: string } | null>(null);
  const [signature, setSignature] = useState('');

  useEffect(() => {
    const t = params.get('tab');
    if (t) setTab(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const changeTab = (id: string) => { setTab(id); setParams({ tab: id }, { replace: true }); };

  const myBalances = useMemo(() => leaveBalances.filter((b) => b.employeeId === me?.id && b.year === new Date().getFullYear()), [leaveBalances, me]);
  const myLeaves = leaveRequests.filter((l) => l.employeeId === me?.id).sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
  const myDocs = documents.filter((d) => d.employeeId === me?.id);
  const mySlips = payrollRuns.filter((r) => r.status === 'Locked').flatMap((r) => r.payslips.filter((p) => p.employeeId === me?.id).map((p) => ({ run: r, slip: p }))).sort((a, b) => b.run.month.localeCompare(a.run.month));
  const myOnboarding = onboardingRecords.find((r) => r.employeeId === me?.id && r.status !== 'Completed');
  const myConsent = consents.find((c) => c.employeeId === me?.id);
  const nextHoliday = holidays.filter((h) => h.date >= todayISO()).sort((a, b) => a.date.localeCompare(b.date))[0];

  if (!me || !account) {
    return <EmptyState icon={UserCircle} title="Profile not available" description="Your login is not linked to an employee record." action={<Button onClick={() => navigate('/dashboard')}>Back to home</Button>} />;
  }

  const openEdit = () => {
    setForm({ phone: me.phone, personalEmail: me.personalEmail, address: me.address, city: me.city, state: me.state, pincode: me.pincode, emergencyName: me.emergencyName, emergencyRelation: me.emergencyRelation, emergencyPhone: me.emergencyPhone, bankName: me.bankName, bankAccount: me.bankAccount, bankIfsc: me.bankIfsc });
    setEditOpen(true);
  };

  const saveProfile = () => {
    if (!form) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.personalEmail.trim())) { toast('Enter a valid personal email.', 'error'); return; }
    const nonSensitive: Partial<Employee> = {
      phone: form.phone, personalEmail: form.personalEmail, address: form.address, city: form.city, state: form.state, pincode: form.pincode,
      emergencyName: form.emergencyName, emergencyRelation: form.emergencyRelation, emergencyPhone: form.emergencyPhone,
    };
    const sensitive: Record<string, string> = {};
    if (form.bankName !== me.bankName) sensitive.bankName = form.bankName;
    if (form.bankAccount !== me.bankAccount) sensitive.bankAccount = form.bankAccount;
    if (form.bankIfsc !== me.bankIfsc) sensitive.bankIfsc = form.bankIfsc;
    requestProfileUpdate(me.id, nonSensitive, sensitive);
    toast(Object.keys(sensitive).length ? 'Contact details updated. Bank detail changes are queued for HR verification.' : 'Profile updated successfully.', 'success');
    setEditOpen(false);
  };

  const downloadDoc = (d: (typeof myDocs)[number]) => {
    exportTablePDF({ filename: `${d.name.replace(/\s+/g, '_')}_v${d.version}.pdf`, title: d.name, subtitle: `${d.category} · v${d.version}`, orientation: 'portrait', headers: ['Field', 'Detail'], rows: [['Employee', fullName(me)], ['File', d.fileName], ['Uploaded', fmtDate(d.uploadedAt)], ['E-signature', d.signed ? `Signed by ${d.signatureName}` : 'Not signed'], ['Note', 'Demo summary PDF. Original files live in secure object storage in production.']] });
    toast('Demo PDF summary downloaded.', 'success');
  };

  const prefs = account.notificationPrefs;

  return (
    <div>
      <PageHeader eyebrow="Self service" title="My workspace" subtitle={`${ROLE_LABELS[account.role]} · ${account.loginId} — everything about you in one place: profile, time off, pay, documents, onboarding and preferences.`} />

      <Card className="mb-5 overflow-hidden p-0">
        <div className="flex flex-col gap-4 bg-gradient-to-r from-ink-900 via-ink-900 to-brand-900 p-5 text-white sm:flex-row sm:items-center sm:p-6">
          <Avatar employee={me} size="lg" className="ring-4 ring-white/20" />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-bold">{fullName(me)}</h2>
            <p className="mt-0.5 text-sm text-slate-300">{me.designation} · {departments.find((d) => d.id === me.departmentId)?.name} · {locations.find((l) => l.id === me.locationId)?.name}</p>
            <p className="mt-1 text-xs text-slate-400">{me.id} · {me.email} · joined {fmtDate(me.joinDate)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" className="!border-white/20 !bg-white/10 !text-white hover:!bg-white/20" icon={Pencil} onClick={() => changeTab('profile')}>My profile</Button>
            <Button size="sm" className="!bg-white !text-ink-900 hover:!bg-slate-100" icon={CalendarDays} onClick={() => navigate('/leave?apply=1')}>Apply leave</Button>
          </div>
        </div>
        <Tabs className="px-4 sm:px-6" active={tab} onChange={changeTab} tabs={[
          { id: 'overview', label: 'Overview' }, { id: 'profile', label: 'Profile' }, { id: 'timeoff', label: 'Time off' }, { id: 'paydocs', label: 'Pay & documents' },
          ...(myOnboarding ? [{ id: 'onboarding', label: 'My onboarding' }] : []), { id: 'preferences', label: 'Preferences & privacy' },
        ]} />
      </Card>

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Leave balance" value={`${myBalances.reduce((a, b) => a + Math.max(0, b.accrued + b.carriedForward + b.adjustment - b.used), 0).toFixed(1)} days`} icon={CalendarDays} hint="Across all leave types" tone="brand" />
            <StatCard label="Latest net pay" value={mySlips[0] ? inr(mySlips[0].slip.netPay) : '—'} icon={Wallet} hint={mySlips[0] ? mySlips[0].run.periodLabel : 'No payslip yet'} tone="success" />
            <StatCard label="Next holiday" value={nextHoliday ? nextHoliday.name : '—'} icon={Sparkles} hint={nextHoliday ? fmtDate(nextHoliday.date) : 'No upcoming holiday'} tone="purple" />
            <StatCard label="Documents on file" value={myDocs.length} icon={FileText} hint={`${myDocs.filter((d) => d.signed).length} e-signed`} tone="info" />
          </div>
          {myOnboarding && (
            <InfoBanner tone="brand" icon={Sparkles} title={`Welcome aboard! Your onboarding is ${myOnboarding.tasks.length ? Math.round((myOnboarding.tasks.filter((t) => t.completed).length / myOnboarding.tasks.length) * 100) : 0}% complete`}>
              Complete your document, policy and e-signature tasks before day one. <button className="font-bold underline" onClick={() => changeTab('onboarding')}>Open my onboarding</button>
            </InfoBanner>
          )}
          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-bold text-ink-900">Leave balances</h3><button className="link text-xs" onClick={() => changeTab('timeoff')}>View all</button></div>
              <div className="space-y-3">
                {myBalances.slice(0, 5).map((b) => {
                  const lt = leaveTypes.find((t) => t.id === b.leaveTypeId);
                  const avail = Math.max(0, b.accrued + b.carriedForward + b.adjustment - b.used);
                  const total = b.accrued + b.carriedForward + b.adjustment || 1;
                  return (
                    <div key={b.id}>
                      <div className="mb-1 flex items-center justify-between text-xs"><span className="font-semibold text-ink-700">{lt?.name}</span><span className="text-ink-500"><b className="text-ink-800">{avail.toFixed(1)}</b> / {total.toFixed(1)} days</span></div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (avail / total) * 100)}%`, background: lt?.color || '#4f46e5' }} /></div>
                    </div>
                  );
                })}
              </div>
            </Card>
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-bold text-ink-900">Recent requests</h3><button className="link text-xs" onClick={() => navigate('/leave')}>Open Leave</button></div>
              {!myLeaves.length ? <p className="text-xs text-ink-500">No leave requests yet.</p> : (
                <div className="space-y-2.5">
                  {myLeaves.slice(0, 4).map((l) => (
                    <div key={l.id} className="flex items-center justify-between gap-2 rounded-xl border border-ink-100 px-3 py-2.5">
                      <div className="min-w-0"><p className="truncate text-xs font-semibold text-ink-800">{leaveTypes.find((t) => t.id === l.leaveTypeId)?.name} · {l.durationDays} day{l.durationDays === 1 ? '' : 's'}</p><p className="text-[11px] text-ink-500">{fmtDate(l.startDate)} → {fmtDate(l.endDate)}</p></div>
                      <Badge tone={l.status === 'Approved' ? 'success' : l.status === 'Rejected' ? 'danger' : l.status === 'Cancelled' ? 'neutral' : 'warning'}>{l.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
          <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div><h3 className="text-sm font-bold text-ink-900">Looking for something?</h3><p className="mt-0.5 text-xs text-ink-500">Jump to any HR task: apply leave, submit an expense, see payslips, raise a ticket or ask Nova AI.</p></div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => navigate('/expenses')}>New expense</Button>
              <Button size="sm" variant="secondary" onClick={() => navigate('/helpdesk')}>Helpdesk</Button>
              <Button size="sm" onClick={() => navigate('/assistant')} icon={Sparkles}>Ask Nova AI</Button>
            </div>
          </Card>
        </div>
      )}

      {tab === 'profile' && (
        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div><h3 className="font-display text-base font-bold text-ink-900">Personal & contact details</h3><p className="text-xs text-ink-500">Keep these up to date. Contact details save instantly; bank details need HR verification.</p></div>
              <Button size="sm" icon={Pencil} onClick={openEdit}>Edit profile</Button>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
              <KeyValue label="Employee ID">{me.id}</KeyValue><KeyValue label="Work email">{me.email}</KeyValue><KeyValue label="Personal email">{me.personalEmail}</KeyValue><KeyValue label="Phone">{me.phone}</KeyValue>
              <KeyValue label="Date of birth">{fmtDate(me.dob)}</KeyValue><KeyValue label="Gender">{me.gender}</KeyValue><KeyValue label="Blood group">{me.bloodGroup}</KeyValue><KeyValue label="Marital status">{me.maritalStatus}</KeyValue>
              <KeyValue label="Address" className="col-span-2">{me.address}, {me.city}, {me.state} {me.pincode}</KeyValue>
              <KeyValue label="Emergency contact" className="col-span-2">{me.emergencyName} ({me.emergencyRelation}) · {me.emergencyPhone}</KeyValue>
            </dl>
          </Card>
          <Card className="p-5 sm:p-6">
            <div className="mb-4"><h3 className="font-display text-base font-bold text-ink-900">Job information</h3><p className="text-xs text-ink-500">Maintained by HR. Raise a helpdesk ticket if something is wrong.</p></div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
              <KeyValue label="Designation">{me.designation}</KeyValue><KeyValue label="Department">{departments.find((d) => d.id === me.departmentId)?.name}</KeyValue><KeyValue label="Reporting manager">{me.managerId ? fullName(employees.find((e) => e.id === me.managerId) || { firstName: '—', lastName: '' }) : '—'}</KeyValue><KeyValue label="Location">{locations.find((l) => l.id === me.locationId)?.name}</KeyValue>
              <KeyValue label="Employment type">{me.employmentType}</KeyValue><KeyValue label="Work mode">{me.workMode}</KeyValue><KeyValue label="Date of joining">{fmtDate(me.joinDate)}</KeyValue><KeyValue label="Grade">{me.grade}</KeyValue>
            </dl>
          </Card>
          <Card className="p-5 sm:p-6">
            <div className="mb-3 flex items-center gap-2"><Landmark className="h-4 w-4 text-ink-400" /><h3 className="font-display text-base font-bold text-ink-900">Bank details</h3><Badge tone="neutral"><ShieldCheck className="h-3 w-3" /> Masked</Badge></div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4"><KeyValue label="Bank">{me.bankName || '—'}</KeyValue><KeyValue label="Account number">{maskAccount(me.bankAccount)}</KeyValue><KeyValue label="IFSC">{me.bankIfsc || '—'}</KeyValue><KeyValue label="PAN">{me.pan || '—'}</KeyValue></dl>
            <p className="mt-4 text-[11px] text-ink-500">Bank changes go to HR Admin for approval. Until approved, the existing details stay active for payroll.</p>
          </Card>
        </div>
      )}

      {tab === 'timeoff' && (
        <div className="grid gap-5 xl:grid-cols-5">
          <Card className="p-5 xl:col-span-2">
            <h3 className="mb-4 text-sm font-bold text-ink-900">Leave balances · {new Date().getFullYear()}</h3>
            <div className="space-y-4">
              {myBalances.map((b) => {
                const lt = leaveTypes.find((t) => t.id === b.leaveTypeId);
                const avail = Math.max(0, b.accrued + b.carriedForward + b.adjustment - b.used);
                return (
                  <div key={b.id} className="rounded-xl border border-ink-100 p-3.5">
                    <div className="flex items-center justify-between"><p className="text-xs font-bold text-ink-800"><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: lt?.color }} />{lt?.name}</p><p className="text-sm font-bold text-ink-900">{avail.toFixed(1)} <span className="text-[11px] font-medium text-ink-400">days available</span></p></div>
                    <p className="mt-1 text-[11px] text-ink-500">Accrued {b.accrued.toFixed(1)} · carried forward {b.carriedForward.toFixed(1)} · used {b.used.toFixed(1)}</p>
                  </div>
                );
              })}
            </div>
            <Button className="mt-4 w-full" icon={CalendarDays} onClick={() => navigate('/leave?apply=1')}>Apply for leave</Button>
          </Card>
          <Card className="overflow-hidden xl:col-span-3">
            <div className="flex items-center justify-between border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">My leave requests</h3><span className="text-[11px] text-ink-500">{myLeaves.length} total</span></div>
            {!myLeaves.length ? <EmptyState icon={CalendarDays} title="No leave requests yet" description="Apply for time off and it will show up here with live approval status." /> : (
              <div className="divide-y divide-ink-100">
                {myLeaves.map((l) => (
                  <div key={l.id} className="flex items-start justify-between gap-3 px-4 py-3">
                    <div className="min-w-0"><p className="text-xs font-bold text-ink-800">{leaveTypes.find((t) => t.id === l.leaveTypeId)?.name} · {l.durationDays} day{l.durationDays === 1 ? '' : 's'}</p><p className="mt-0.5 text-[11px] text-ink-500">{fmtDate(l.startDate)} → {fmtDate(l.endDate)} · applied {fmtDate(l.appliedAt)}</p><p className="mt-1 truncate text-[11px] text-ink-600">{l.reason}</p></div>
                    <Badge tone={l.status === 'Approved' ? 'success' : l.status === 'Rejected' ? 'danger' : l.status === 'Cancelled' ? 'neutral' : 'warning'}>{l.status}</Badge>
                  </div>
                ))}
              </div>
            )}
            <div className="border-t border-ink-100 p-3"><Button variant="secondary" size="sm" className="w-full" onClick={() => navigate('/leave')}>Open leave module <ArrowRight className="h-3.5 w-3.5" /></Button></div>
          </Card>
        </div>
      )}

      {tab === 'paydocs' && (
        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Payslips</h3><p className="text-xs text-ink-500">Only locked and published payroll runs appear here. Download a signed PDF for your records.</p></div>
            {!mySlips.length ? <EmptyState icon={Wallet} title="No payslips yet" description="Payslips appear after the first payroll run is approved and published." /> : (
              <div className="overflow-x-auto"><table className="table-base min-w-[620px]"><thead><tr><th>Period</th><th>Paid on</th><th>Days payable</th><th>Gross</th><th>Deductions</th><th>Net pay</th><th className="text-right">Payslip</th></tr></thead><tbody>
                {mySlips.map(({ run, slip }) => (
                  <tr key={run.id}><td className="text-xs font-semibold text-ink-800">{run.periodLabel} {run.status === 'Locked' && <Badge tone="success" className="ml-1">Published</Badge>}</td><td className="text-xs text-ink-600">{fmtDate(run.payDate)}</td><td className="text-xs">{slip.daysPayable}</td><td className="text-xs">{inr(slip.grossEarnings)}</td><td className="text-xs">{inr(slip.totalDeductions)}</td><td className="text-xs font-bold text-ink-900">{inr(slip.netPay)}</td>
                    <td className="text-right"><Button size="xs" variant="secondary" icon={Download} onClick={() => { payslipPDF(me, run, slip, settings); toast('Payslip PDF downloaded.', 'success'); }}>PDF</Button></td></tr>
                ))}
              </tbody></table></div>
            )}
          </Card>
          <Card className="overflow-hidden">
            <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">My documents</h3><p className="text-xs text-ink-500">Letters, identity proofs and certificates linked to your employee record.</p></div>
            {!myDocs.length ? <EmptyState icon={FileText} title="No documents yet" description="HR-uploaded letters and certificates will show up here." /> : (
              <div className="divide-y divide-ink-100">
                {myDocs.map((d) => (
                  <div key={d.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><FileText className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-ink-800">{d.name} <span className="font-medium text-ink-400">v{d.version}</span></p><p className="truncate text-[11px] text-ink-500">{d.category} · uploaded {fmtDate(d.uploadedAt)}</p></div>
                    <Badge tone={d.signed ? 'success' : 'neutral'}>{d.signed ? 'Signed' : 'Unsigned'}</Badge>
                    <Button size="xs" variant="secondary" icon={Download} onClick={() => downloadDoc(d)}>Download</Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'onboarding' && myOnboarding && (() => {
        const done = myOnboarding.tasks.filter((t) => t.completed).length;
        const pct = Math.round((done / Math.max(1, myOnboarding.tasks.length)) * 100);
        return (
          <div className="space-y-5">
            <Card className="p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div><h3 className="font-display text-base font-bold text-ink-900">Your onboarding journey</h3><p className="text-xs text-ink-500">Joining date {fmtDate(myOnboarding.startDate)} · status {myOnboarding.status}{myOnboarding.buddyId ? ` · buddy ${fullName(employees.find((e) => e.id === myOnboarding.buddyId) || { firstName: '—', lastName: '' })}` : ''}</p></div>
                <div className="text-right"><p className="font-display text-2xl font-bold text-brand-600">{pct}%</p><p className="text-[11px] text-ink-500">{done} of {myOnboarding.tasks.length} tasks done</p></div>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${pct}%` }} /></div>
            </Card>
            <Card className="divide-y divide-ink-100 overflow-hidden">
              {myOnboarding.tasks.map((t) => (
                <div key={t.id} className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center">
                  <button onClick={() => { if (t.ownerRole === 'New Hire' && !t.completed) { toggleOnboardingTask(myOnboarding.id, t.id); toast('Task completed.', 'success'); } else if (t.completed) toast('This task is already complete. Your buddy/HR can reopen it if needed.', 'info'); else toast(`This task is owned by ${t.ownerRole}. They will complete it.`, 'info'); }} className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold transition ${t.completed ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-ink-300 bg-white hover:border-brand-400'}`}>{t.completed ? '✓' : ''}</button>
                  <div className="min-w-0 flex-1"><p className={`text-xs font-semibold ${t.completed ? 'text-ink-400 line-through' : 'text-ink-800'}`}>{t.title}</p><p className="text-[11px] text-ink-500">{t.category} · owner {t.ownerRole} · due {fmtDate(myOnboarding.startDate)}{t.completedAt ? ` · done ${fmtDate(t.completedAt)}` : ''}</p></div>
                  {t.requiresSignature && !t.signedBy && t.ownerRole === 'New Hire' && <Button size="xs" variant="secondary" icon={Pencil} onClick={() => { setSignTask({ recordId: myOnboarding.id, taskId: t.id, title: t.title }); setSignature(fullName(me)); }}>E-sign</Button>}
                  {t.signedBy && <Badge tone="success">Signed</Badge>}
                  {t.category === 'Documents' && t.ownerRole === 'New Hire' && <Button size="xs" variant="secondary" icon={Upload} onClick={() => { uploadOnboardingDocument(myOnboarding.id, t.documentName || t.title); toast(`${t.documentName || t.title} uploaded.`, 'success'); }}>Upload</Button>}
                </div>
              ))}
            </Card>
            {myOnboarding.documentsUploaded.length > 0 && <InfoBanner tone="success" title="Documents submitted">You have submitted: {myOnboarding.documentsUploaded.join(', ')}. HR will verify them.</InfoBanner>}
          </div>
        );
      })()}

      {tab === 'preferences' && (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card className="p-5">
            <div className="mb-4 flex items-center gap-2"><Bell className="h-4 w-4 text-ink-400" /><h3 className="font-display text-base font-bold text-ink-900">Notification preferences</h3></div>
            <div className="space-y-4">
              {([['email', 'Email notifications', 'Approvals, payslips, announcements and reminders sent to your work email.'], ['push', 'Push notifications', 'Real-time alerts on your desktop and mobile devices.'], ['inApp', 'In-app notifications', 'Bell alerts inside NovaHR.'], ['digest', 'Weekly digest', 'A Monday summary of pending actions and company updates.']] as const).map(([key, label, desc]) => (
                <Toggle key={key} checked={prefs[key]} onChange={(v) => { updateAccountPrefs(account.id, { ...prefs, [key]: v }); toast('Notification preferences saved.', 'success'); }} label={label} description={desc} />
              ))}
            </div>
          </Card>
          <div className="space-y-5">
            <Card className="p-5">
              <div className="mb-4 flex items-center gap-2"><Globe className="h-4 w-4 text-ink-400" /><h3 className="font-display text-base font-bold text-ink-900">Language & display</h3></div>
              <Field label="Interface language"><Select value={language} onChange={(e) => { setLanguage(e.target.value as 'en' | 'hi'); toast(e.target.value === 'hi' ? 'भाषा हिंदी में बदल गई।' : 'Language set to English.', 'success'); }}><option value="en">English</option><option value="hi">हिंदी (Hindi)</option></Select></Field>
              <p className="mt-2 text-[11px] text-ink-500">Navigation and key headings switch language instantly. Data such as names are shown as entered.</p>
            </Card>
            <Card className="p-5">
              <div className="mb-4 flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-ink-400" /><h3 className="font-display text-base font-bold text-ink-900">Privacy & consent</h3></div>
              {myConsent ? (
                <div className="space-y-4">
                  <Toggle checked={myConsent.analytics} onChange={(v) => { updateConsent(me.id, { analytics: v }); toast('Consent updated.', 'success'); }} label="People analytics" description="Allow anonymised workforce analytics to improve engagement and retention." />
                  <Toggle checked={myConsent.marketing} onChange={(v) => { updateConsent(me.id, { marketing: v }); toast('Consent updated.', 'success'); }} label="Event & wellbeing communications" description="Occasional invitations and wellness programmes." />
                  <div className="rounded-xl border border-ink-100 p-3.5">
                    <p className="text-xs font-bold text-ink-800">Your data rights</p>
                    <p className="mt-0.5 text-[11px] text-ink-500">Request a copy or correction of your personal data, or erasure where legally allowed. HR processes requests within 30 days.</p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {myConsent.erasureRequested && myConsent.erasureRequested !== 'None' ? <Badge tone="warning">Erasure request: {myConsent.erasureRequested}</Badge> : <Button size="xs" variant="secondary" onClick={() => { requestDataAction(me.id, 'erasure'); toast('Data erasure request submitted to HR.', 'success'); }}>Request data erasure</Button>}
                      {myConsent.correctionRequested ? <Badge tone="warning">Correction request pending</Badge> : <Button size="xs" variant="secondary" onClick={() => { requestDataAction(me.id, 'correction'); toast('Data correction request submitted to HR.', 'success'); }}>Request correction</Button>}
                    </div>
                  </div>
                </div>
              ) : <p className="text-xs text-ink-500">No consent record found.</p>}
            </Card>
            <Card className="p-5">
              <h3 className="font-display text-base font-bold text-ink-900">More self-service</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => navigate('/benefits')}>My benefits</Button>
                <Button size="sm" variant="secondary" onClick={() => navigate('/documents')}>My documents</Button>
                <Button size="sm" variant="secondary" onClick={() => navigate('/learning')}>My learning</Button>
                <Button size="sm" variant="secondary" onClick={() => navigate('/helpdesk')}>Helpdesk tickets</Button>
              </div>
            </Card>
          </div>
        </div>
      )}

      <Modal open={editOpen && !!form} onClose={() => setEditOpen(false)} title="Edit my profile" description="Contact changes apply immediately. Bank detail changes go to HR Admin for verification before they replace current payroll details." size="lg"
        footer={<><Button variant="secondary" onClick={() => setEditOpen(false)}>Cancel</Button><Button onClick={saveProfile}>Save changes</Button></>}>
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="Personal email"><Input type="email" value={form.personalEmail} onChange={(e) => setForm({ ...form, personalEmail: e.target.value })} /></Field>
            <Field label="Address" className="sm:col-span-2"><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
            <Field label="City"><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
            <Field label="State"><Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></Field>
            <Field label="PIN code"><Input value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} /></Field>
            <Field label="Emergency contact name"><Input value={form.emergencyName} onChange={(e) => setForm({ ...form, emergencyName: e.target.value })} /></Field>
            <Field label="Relationship"><Input value={form.emergencyRelation} onChange={(e) => setForm({ ...form, emergencyRelation: e.target.value })} /></Field>
            <Field label="Emergency phone"><Input value={form.emergencyPhone} onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })} /></Field>
            <div className="sm:col-span-2"><p className="mb-2 mt-1 text-xs font-bold uppercase tracking-wide text-ink-400">Bank details · requires HR approval</p></div>
            <Field label="Bank name"><Input value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} /></Field>
            <Field label="Account number"><Input value={form.bankAccount} onChange={(e) => setForm({ ...form, bankAccount: e.target.value })} /></Field>
            <Field label="IFSC code"><Input value={form.bankIfsc} onChange={(e) => setForm({ ...form, bankIfsc: e.target.value.toUpperCase() })} /></Field>
            <Field label="Note" className="sm:col-span-2"><Textarea className="min-h-[60px]" placeholder="Optional context for HR (not sent in demo)" disabled /></Field>
          </div>
        )}
      </Modal>

      <Modal open={!!signTask} onClose={() => setSignTask(null)} title="E-sign onboarding document" description={signTask?.title} size="md"
        footer={<><Button variant="secondary" onClick={() => setSignTask(null)}>Cancel</Button><Button icon={Pencil} onClick={() => { if (signTask && signature.trim()) { signOnboardingTask(signTask.recordId, signTask.taskId, signature.trim()); toast('Document e-signed successfully.', 'success'); setSignTask(null); } else toast('Type your full name to sign.', 'error'); }}>Sign now</Button></>}>
        <InfoBanner tone="brand" title="Electronic signature">Typing your name is your legal electronic signature. It is recorded with a timestamp in the onboarding record and audit log.</InfoBanner>
        <Field label="Full name" required className="mt-4"><Input value={signature} onChange={(e) => setSignature(e.target.value)} /></Field>
        <div className="mt-4 rounded-xl border border-ink-200 bg-ink-50/50 p-4 font-serif text-2xl italic text-ink-800">{signature || 'Your signature'}</div>
      </Modal>
    </div>
  );
}
