import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { useAppStore } from '../store';
import type { LeaveRequest } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, Select, StatCard, Tabs, Textarea, toast } from '../components/ui';
import { cn, fmtDate, fullName, todayISO } from '../lib/utils';

export default function Leave() {
  const [params, setParams] = useSearchParams();
  const employees = useAppStore((s) => s.employees);
  const accounts = useAppStore((s) => s.accounts);
  const session = useAppStore((s) => s.session);
  const leaveTypes = useAppStore((s) => s.leaveTypes);
  const leaveBalances = useAppStore((s) => s.leaveBalances);
  const requests = useAppStore((s) => s.leaveRequests);
  const holidays = useAppStore((s) => s.holidays);
  const applyLeave = useAppStore((s) => s.applyLeave);
  const approveLeave = useAppStore((s) => s.approveLeave);
  const rejectLeave = useAppStore((s) => s.rejectLeave);
  const cancelLeave = useAppStore((s) => s.cancelLeave);
  const modifyLeave = useAppStore((s) => s.modifyLeave);
  const escalateLeave = useAppStore((s) => s.escalateLeave);
  const runAutomations = useAppStore((s) => s.runAutomations);

  const account = accounts.find((a) => a.id === session?.accountId);
  const me = employees.find((e) => e.id === account?.employeeId);
  const role = account?.role || 'employee';
  const isHr = ['super_admin', 'hr_admin'].includes(role);
  const isManager = role === 'manager';
  const isViewer = ['auditor', 'executive'].includes(role);
  const teamIds = useMemo(() => me ? [me.id, ...employees.filter((e) => e.managerId === me.id).map((e) => e.id)] : [], [employees, me]);
  const canApprove = isHr || isManager;

  const [tab, setTab] = useState(params.get('tab') || 'my');
  const [applyOpen, setApplyOpen] = useState(params.get('apply') === '1');
  const [form, setForm] = useState({ leaveTypeId: leaveTypes[0]?.id || '', startDate: todayISO(), endDate: todayISO(), reason: '', contactDuringLeave: '' });
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [modifyId, setModifyId] = useState<string | null>(null);
  const [modForm, setModForm] = useState({ startDate: '', endDate: '', reason: '' });
  const [month, setMonth] = useState(todayISO().slice(0, 7));

  useEffect(() => {
    const t = params.get('tab'); if (t) setTab(t);
    if (params.get('apply') === '1') setApplyOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const changeTab = (id: string) => { setTab(id); setParams(id === 'my' ? {} : { tab: id }, { replace: true }); };

  const myBalances = leaveBalances.filter((b) => b.employeeId === me?.id && b.year === new Date().getFullYear());
  const mine = requests.filter((r) => r.employeeId === me?.id).sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
  const scoped = isHr || isViewer ? requests : isManager ? requests.filter((r) => teamIds.includes(r.employeeId)) : mine;
  const pendingManager = requests.filter((r) => r.status === 'Pending Manager' && ((isManager && r.employeeId !== me?.id && teamIds.includes(r.employeeId)) || isHr));
  const pendingHr = requests.filter((r) => r.status === 'Pending HR' && isHr);
  const queue = tab === 'approvals' ? (role === 'manager' ? [...pendingManager, ...requests.filter((r) => r.status === 'Pending HR' && teamIds.includes(r.employeeId))] : [...pendingManager, ...pendingHr]) : [];
  const typeOf = (id: string) => leaveTypes.find((t) => t.id === id);
  const empOf = (id: string) => employees.find((e) => e.id === id);
  const pendingForMe = role === 'manager' ? pendingManager.length : isHr ? pendingManager.length + pendingHr.length : 0;

  const submitApply = () => {
    if (!form.leaveTypeId) { toast('Choose a leave type.', 'error'); return; }
    if (form.endDate < form.startDate) { toast('End date cannot be before the start date.', 'error'); return; }
    if (!form.reason.trim()) { toast('Add a reason for your leave.', 'error'); return; }
    const res = applyLeave(form);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) { setApplyOpen(false); setForm({ ...form, reason: '', contactDuringLeave: '' }); runAutomations(); changeTab('my'); }
  };

  const doApprove = (r: LeaveRequest) => { const res = approveLeave(r.id); toast(res.message, res.ok ? 'success' : 'error'); };
  const doReject = () => { if (!rejectId) return; const res = rejectLeave(rejectId, rejectNote); toast(res.message, res.ok ? 'success' : 'error'); setRejectId(null); setRejectNote(''); };

  const calendarDays = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const total = new Date(y, m, 0).getDate();
    const startPad = (first.getDay() + 6) % 7;
    return { startPad, total };
  }, [month]);
  const monthLeave = scoped.filter((r) => r.status === 'Approved' && r.startDate.slice(0, 7) <= month && r.endDate.slice(0, 7) >= month);
  const onLeaveOn = (iso: string) => monthLeave.filter((r) => r.startDate <= iso && r.endDate >= iso);
  const monthHoliday = (iso: string) => holidays.find((h) => h.date === iso && (isHr || isManager ? true : h.locations === 'all' || h.locations.includes(me?.locationId || '')));

  return (
    <div>
      <PageHeader eyebrow="Time & pay" title="Leave management" subtitle="Balances, requests, multi-level approvals, team calendar, holidays and policies. Overdue approvals escalate automatically."
        actions={<Button icon={Plus} onClick={() => setApplyOpen(true)}>Apply for leave</Button>} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="My available leave" value={`${myBalances.reduce((a, b) => a + Math.max(0, b.accrued + b.carriedForward + b.adjustment - b.used), 0).toFixed(1)} days`} icon={CalendarDays} hint={`${myBalances.length} leave types`} tone="brand" />
        <StatCard label="My pending requests" value={mine.filter((r) => ['Pending Manager', 'Pending HR'].includes(r.status)).length} icon={CalendarDays} hint="Awaiting approval" tone="warning" />
        <StatCard label="Awaiting my approval" value={pendingForMe} icon={Check} hint={isHr ? 'Manager + HR queues' : isManager ? 'Team requests' : 'Not an approver role'} tone={pendingForMe ? 'purple' : 'neutral'} />
        <StatCard label="Approved this year" value={scoped.filter((r) => r.status === 'Approved' && r.startDate.startsWith(String(new Date().getFullYear()))).length} icon={CalendarDays} hint={isHr || isViewer ? 'Company-wide' : isManager ? 'My team' : 'By me'} tone="success" />
      </div>

      <Tabs className="mb-5" active={tab} onChange={changeTab} tabs={[{ id: 'my', label: 'My leave' }, ...(canApprove || isViewer ? [{ id: 'approvals', label: `Approvals${pendingForMe ? ` (${pendingForMe})` : ''}` }] : []), { id: 'team', label: isManager ? 'Team calendar' : 'Team & company' }, { id: 'holidays', label: 'Holiday calendar' }, { id: 'policy', label: 'Policy' }]} />

      {tab === 'my' && (
        <div className="grid gap-5 xl:grid-cols-3">
          <div className="space-y-5">
            <Card className="p-5">
              <h3 className="mb-4 text-sm font-bold text-ink-900">My balances · {new Date().getFullYear()}</h3>
              <div className="space-y-4">
                {myBalances.map((b) => { const lt = typeOf(b.leaveTypeId); const avail = Math.max(0, b.accrued + b.carriedForward + b.adjustment - b.used); return (
                  <div key={b.id}><div className="flex items-center justify-between text-xs"><span className="font-semibold text-ink-700"><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: lt?.color }} />{lt?.name}</span><span className="text-ink-500"><b className="text-ink-900">{avail.toFixed(1)}</b> days</span></div><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (avail / Math.max(1, b.accrued + b.carriedForward + b.adjustment)) * 100)}%`, background: lt?.color || '#4f46e5' }} /></div><p className="mt-1 text-[10px] text-ink-400">Accrued {b.accrued} · carried {b.carriedForward} · used {b.used}</p></div>
                ); })}
                {!myBalances.length && <p className="text-xs text-ink-500">No leave balances yet.</p>}
              </div>
              <Button className="mt-4 w-full" icon={Plus} onClick={() => setApplyOpen(true)}>Apply for leave</Button>
            </Card>
            <InfoBanner tone="info" title="How approvals work">Your request goes to your reporting manager (or HR if you have none), then to HR for final approval. Requests pending over 24 hours are flagged and over 48 hours auto-escalate.</InfoBanner>
          </div>
          <Card className="overflow-hidden xl:col-span-2">
            <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">My leave requests</h3><p className="text-[11px] text-ink-500">Track status, cancel pending requests or modify dates before approval.</p></div>
            {!mine.length ? <EmptyState icon={CalendarDays} title="No leave requests yet" description="Apply for time off and track it here." action={<Button size="sm" onClick={() => setApplyOpen(true)}>Apply for leave</Button>} /> : (
              <div className="divide-y divide-ink-100">
                {mine.map((r) => { const lt = typeOf(r.leaveTypeId); const pending = ['Pending Manager', 'Pending HR'].includes(r.status); return (
                  <div key={r.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs font-bold text-ink-900"><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: lt?.color }} />{lt?.name} · {r.durationDays} day{r.durationDays === 1 ? '' : 's'}{r.escalated && <Badge tone="danger" className="ml-2">Escalated</Badge>}</p><p className="mt-1 text-[11px] text-ink-500">{fmtDate(r.startDate)} → {fmtDate(r.endDate)} · applied {fmtDate(r.appliedAt)} · {r.id}</p></div><Badge tone={r.status === 'Approved' ? 'success' : r.status === 'Rejected' ? 'danger' : r.status === 'Cancelled' ? 'neutral' : 'warning'}>{r.status}</Badge></div>
                    <p className="mt-2 text-xs text-ink-600">{r.reason}</p>
                    {r.modifiedFrom && <p className="mt-1 text-[11px] text-amber-600">Dates modified from: {r.modifiedFrom}</p>}
                    {r.managerAction && <p className="mt-1 text-[11px] text-ink-500">Manager {r.managerAction.by} {r.managerAction.at ? `· ${fmtDate(r.managerAction.at)}` : ''} {r.managerAction.note ? `· “${r.managerAction.note}”` : ''}</p>}
                    {r.hrAction && <p className="mt-0.5 text-[11px] text-ink-500">HR {r.hrAction.by} · {fmtDate(r.hrAction.at)} {r.hrAction.note ? `· “${r.hrAction.note}”` : ''}</p>}
                    {pending && <div className="mt-2.5 flex flex-wrap gap-2"><Button size="xs" variant="secondary" onClick={() => { setModifyId(r.id); setModForm({ startDate: r.startDate, endDate: r.endDate, reason: r.reason }); }}>Modify dates</Button><Button size="xs" variant="secondary" onClick={() => { const res = cancelLeave(r.id); toast(res.message, res.ok ? 'success' : 'error'); }}>Cancel request</Button></div>}
                  </div>
                ); })}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'approvals' && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 p-4"><div><h3 className="text-sm font-bold text-ink-900">Pending approvals</h3><p className="text-[11px] text-ink-500">{role === 'manager' ? 'Requests from your direct reports. HR gives final approval after you.' : 'Manager-level and HR-level leave requests awaiting action.'}</p></div><Badge tone={queue.length ? 'warning' : 'success'}>{queue.length} pending</Badge></div>
          {!queue.length ? <EmptyState icon={Check} title="You are all caught up" description="No leave requests are waiting for your approval." /> : (
            <div className="divide-y divide-ink-100">
              {queue.map((r: LeaveRequest) => { const e = empOf(r.employeeId); const lt = typeOf(r.leaveTypeId); return (
                <div key={r.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <Avatar employee={e} size="md" />
                    <div className="min-w-0"><p className="text-sm font-bold text-ink-900">{e ? fullName(e) : r.employeeId} <span className="font-normal text-ink-500">· {e?.designation}</span>{r.escalated && <Badge tone="danger" className="ml-2">Escalated</Badge>}</p><p className="mt-0.5 text-xs text-ink-600">{lt?.name} · {r.durationDays} day{r.durationDays === 1 ? '' : 's'} · {fmtDate(r.startDate)} → {fmtDate(r.endDate)}</p><p className="mt-1 text-xs text-ink-500">“{r.reason}”</p><p className="mt-1 text-[11px] text-ink-400">Applied {fmtDate(r.appliedAt)} · status {r.status} · {r.contactDuringLeave ? `Contact: ${r.contactDuringLeave}` : 'No contact given'}</p></div>
                    <Badge tone="warning" className="hidden sm:inline-flex">{r.status}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-2 lg:justify-end">
                    <Button size="sm" icon={Check} onClick={() => doApprove(r)}>{r.status === 'Pending Manager' ? (isHr && !(isManager && r.managerId === me?.id) ? 'Complete manager step' : 'Approve') : 'Approve (HR)'}</Button>
                    <Button size="sm" variant="secondary" icon={X} onClick={() => { setRejectId(r.id); setRejectNote(''); }}>Reject</Button>
                    {r.status === 'Pending Manager' && !r.escalated && <Button size="sm" variant="ghost" onClick={() => { escalateLeave(r.id); toast('Request escalated to HR.', 'info'); }}>Escalate</Button>}
                  </div>
                </div>
              ); })}
            </div>
          )}
        </Card>
      )}

      {tab === 'team' && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 p-4">
            <div><h3 className="text-sm font-bold text-ink-900">Leave calendar {isManager ? '· my team' : '· everyone'}</h3><p className="text-[11px] text-ink-500">Approved leaves, weekends and holidays in one view.</p></div>
            <div className="flex items-center gap-1"><Button variant="secondary" size="icon-sm" onClick={() => { const [y, m] = month.split('-').map(Number); setMonth(new Date(y, m - 2, 1).toISOString().slice(0, 7)); }}><ChevronLeft className="h-4 w-4" /></Button><span className="min-w-[130px] text-center text-sm font-bold text-ink-800">{new Date(month + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</span><Button variant="secondary" size="icon-sm" onClick={() => { const [y, m] = month.split('-').map(Number); setMonth(new Date(y, m, 1).toISOString().slice(0, 7)); }}><ChevronRight className="h-4 w-4" /></Button></div>
          </div>
          <div className="grid grid-cols-7 gap-px bg-ink-100 text-center text-[10px] font-bold uppercase tracking-wide text-ink-500">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="bg-white py-2">{d}</div>)}</div>
          <div className="grid grid-cols-7 gap-px bg-ink-100">
            {Array.from({ length: calendarDays.startPad }).map((_, i) => <div key={`pad${i}`} className="min-h-[84px] bg-ink-50/50" />)}
            {Array.from({ length: calendarDays.total }).map((_, i) => {
              const iso = `${month}-${String(i + 1).padStart(2, '0')}`;
              const hol = monthHoliday(iso);
              const weekend = [0, 6].includes(new Date(iso + 'T00:00:00').getDay());
              const people = onLeaveOn(iso);
              return (
                <div key={iso} className={cn('min-h-[84px] bg-white p-1.5 sm:p-2', weekend && 'bg-ink-50/60', iso === todayISO() && 'ring-2 ring-inset ring-brand-400')}>
                  <p className={cn('text-[11px] font-bold', iso === todayISO() ? 'text-brand-600' : 'text-ink-600')}>{i + 1}</p>
                  {hol && <p className="mt-0.5 truncate rounded bg-violet-50 px-1 py-0.5 text-[9px] font-semibold text-violet-700" title={hol.name}>{hol.name}</p>}
                  <div className="mt-1 space-y-0.5">
                    {people.slice(0, 2).map((r) => { const e = empOf(r.employeeId); const lt = typeOf(r.leaveTypeId); return <p key={r.id} className="truncate rounded px-1 py-0.5 text-[9px] font-medium text-white" style={{ background: lt?.color || '#6366f1' }} title={`${e ? fullName(e) : r.employeeId} · ${lt?.name}`}>{e?.firstName} {e?.lastName?.[0]}.</p>; })}
                    {people.length > 2 && <p className="text-[9px] font-semibold text-ink-500">+{people.length - 2} more</p>}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-3 border-t border-ink-100 p-3 text-[11px] text-ink-500">{leaveTypes.filter((t) => monthLeave.some((r) => r.leaveTypeId === t.id)).map((t) => <span key={t.id} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: t.color }} />{t.name}</span>)}<span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-violet-500" />Public holiday</span></div>
        </Card>
      )}

      {tab === 'holidays' && (
        <Card className="overflow-hidden">
          <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Holiday calendar</h3><p className="text-[11px] text-ink-500">Applicable holidays for {me?.locationId}. HR can add or edit holidays in Attendance → Holidays.</p></div>
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {holidays.filter((h) => h.date >= todayISO().slice(0, 4) + '-01-01' && (h.locations === 'all' || h.locations.includes(me?.locationId || ''))).sort((a, b) => a.date.localeCompare(b.date)).map((h) => (
              <div key={h.id} className="flex items-center gap-3 rounded-xl border border-ink-200/70 p-3.5"><div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-50 text-brand-700"><span className="text-sm font-extrabold leading-none">{h.date.slice(8, 10)}</span><span className="mt-0.5 text-[9px] font-bold uppercase">{new Date(h.date + 'T00:00:00').toLocaleDateString('en-IN', { month: 'short' })}</span></div><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-ink-800">{h.name}</p><p className="text-[11px] text-ink-500">{new Date(h.date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long' })}</p></div><Badge tone={h.type === 'National' ? 'brand' : h.type === 'Optional' ? 'purple' : 'neutral'}>{h.type}</Badge></div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'policy' && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {leaveTypes.map((lt) => (
            <Card key={lt.id} className="p-5">
              <div className="flex items-start justify-between gap-2"><div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: lt.color }} /><h3 className="font-display text-base font-bold text-ink-900">{lt.name}</h3></div><Badge tone={lt.paid ? 'success' : 'neutral'}>{lt.paid ? 'Paid' : 'Unpaid'}</Badge></div>
              <p className="mt-2 text-xs leading-relaxed text-ink-600">{lt.description}</p>
              <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]"><div><dt className="text-ink-400">Annual quota</dt><dd className="font-semibold text-ink-800">{lt.annualQuota} days</dd></div><div><dt className="text-ink-400">Accrual</dt><dd className="font-semibold text-ink-800">{lt.accrualPerMonth}/month</dd></div><div><dt className="text-ink-400">Carry forward</dt><dd className="font-semibold text-ink-800">Up to {lt.carryForwardMax} days</dd></div><div><dt className="text-ink-400">Encashable</dt><dd className="font-semibold text-ink-800">{lt.encashable ? 'Yes' : 'No'}</dd></div><div><dt className="text-ink-400">Half day</dt><dd className="font-semibold text-ink-800">{lt.allowHalfDay ? 'Allowed' : 'Not allowed'}</dd></div><div><dt className="text-ink-400">Document</dt><dd className="font-semibold text-ink-800">{lt.requiresDocument ? 'Required' : 'Not required'}</dd></div></dl>
            </Card>
          ))}
        </div>
      )}

      <Modal open={applyOpen} onClose={() => setApplyOpen(false)} title="Apply for leave" description="Your request routes to your manager and then HR. You will see live status in My leave." size="lg" footer={<><Button variant="secondary" onClick={() => setApplyOpen(false)}>Cancel</Button><Button icon={Plus} onClick={submitApply}>Submit request</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Leave type" required className="sm:col-span-2"><Select value={form.leaveTypeId} onChange={(e) => setForm({ ...form, leaveTypeId: e.target.value })}>{leaveTypes.map((lt) => <option key={lt.id} value={lt.id}>{lt.name} ({lt.paid ? 'Paid' : 'Unpaid'})</option>)}</Select></Field>
          <Field label="From date" required><Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value, endDate: form.endDate < e.target.value ? e.target.value : form.endDate })} /></Field>
          <Field label="To date" required><Input type="date" value={form.endDate} min={form.startDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></Field>
          <Field label="Reason" required className="sm:col-span-2"><Textarea className="min-h-[70px]" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Briefly explain the reason for leave" /></Field>
          <Field label="Contact during leave" hint="Optional — phone or email where you can be reached for emergencies."><Input value={form.contactDuringLeave} onChange={(e) => setForm({ ...form, contactDuringLeave: e.target.value })} placeholder="+91 98xxxxxx" /></Field>
          <div className="sm:col-span-2 rounded-xl bg-ink-50 p-3.5 text-[11px] leading-relaxed text-ink-600"><b className="text-ink-800">Before you submit:</b> weekends and holidays inside the range are excluded from the day count. Team coverage rules block requests that would leave your team below minimum staffing. Half-day and hourly options follow each leave type policy.</div>
        </div>
      </Modal>

      <Modal open={!!rejectId} onClose={() => setRejectId(null)} title="Reject leave request" description="Give a clear reason — the employee sees your note and a notification is sent." size="md" footer={<><Button variant="secondary" onClick={() => setRejectId(null)}>Cancel</Button><Button variant="danger" icon={X} onClick={doReject}>Reject request</Button></>}>
        <Field label="Reason for rejection" required><Textarea className="min-h-[80px]" value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} placeholder="e.g. Critical release week, please consider alternate dates" /></Field>
      </Modal>

      <Modal open={!!modifyId} onClose={() => setModifyId(null)} title="Modify leave dates" description="Only the new dates are applied; your balance is recalculated automatically." size="md" footer={<><Button variant="secondary" onClick={() => setModifyId(null)}>Cancel</Button><Button onClick={() => { if (!modifyId) return; const res = modifyLeave(modifyId, modForm); toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) setModifyId(null); }}>Save new dates</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="From date"><Input type="date" value={modForm.startDate} onChange={(e) => setModForm({ ...modForm, startDate: e.target.value })} /></Field><Field label="To date"><Input type="date" value={modForm.endDate} min={modForm.startDate} onChange={(e) => setModForm({ ...modForm, endDate: e.target.value })} /></Field><Field label="Reason" className="sm:col-span-2"><Textarea className="min-h-[60px]" value={modForm.reason} onChange={(e) => setModForm({ ...modForm, reason: e.target.value })} /></Field></div>
      </Modal>
    </div>
  );
}
