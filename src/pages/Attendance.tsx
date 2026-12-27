import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CalendarCheck, Clock, Download, FileSpreadsheet, Plus, RefreshCw, Timer, UserCheck } from 'lucide-react';
import { useAppStore } from '../store';
import type { AttendanceRecord, RosterEntry, ShiftSwapRequest, TimesheetEntry } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, SearchInput, Select, StatCard, Tabs, Textarea, toast } from '../components/ui';
import { exportCSV, exportTablePDF, exportXLSX } from '../lib/exports';
import { addDays, cn, fmtDate, fullName, startOfWeek, todayISO } from '../lib/utils';

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri'] as const;

export default function Attendance() {
  const [params, setParams] = useSearchParams();
  const employees = useAppStore((s) => s.employees);
  const departments = useAppStore((s) => s.departments);
  const accounts = useAppStore((s) => s.accounts);
  const session = useAppStore((s) => s.session);
  const attendance = useAppStore((s) => s.attendance);
  const shifts = useAppStore((s) => s.shifts);
  const rosters = useAppStore((s) => s.rosters);
  const swaps = useAppStore((s) => s.shiftSwaps);
  const timesheets = useAppStore((s) => s.timesheets);
  const regularizations = useAppStore((s) => s.regularizationRequests);
  const holidays = useAppStore((s) => s.holidays);
  const settings = useAppStore((s) => s.settings);
  const clockIn = useAppStore((s) => s.clockIn);
  const clockOut = useAppStore((s) => s.clockOut);
  const addRegularization = useAppStore((s) => s.addRegularization);
  const reviewRegularization = useAppStore((s) => s.reviewRegularization);
  const createTimesheet = useAppStore((s) => s.createTimesheet);
  const submitTimesheet = useAppStore((s) => s.submitTimesheet);
  const reviewTimesheet = useAppStore((s) => s.reviewTimesheet);
  const requestShiftSwap = useAppStore((s) => s.requestShiftSwap);
  const reviewShiftSwap = useAppStore((s) => s.reviewShiftSwap);
  const addHoliday = useAppStore((s) => s.addHoliday);

  const account = accounts.find((a) => a.id === session?.accountId);
  const me = employees.find((e) => e.id === account?.employeeId);
  const role = account?.role || 'employee';
  const isHr = ['super_admin', 'hr_admin', 'payroll_officer', 'auditor', 'executive'].includes(role);
  const isManager = role === 'manager';
  const canApprove = ['super_admin', 'hr_admin', 'manager', 'payroll_officer'].includes(role);
  const teamIds = useMemo(() => me ? [me.id, ...employees.filter((e) => e.managerId === me.id).map((e) => e.id)] : [], [employees, me]);
  const inScope = (empId: string) => isHr || teamIds.includes(empId);

  const [tab, setTab] = useState(params.get('tab') || 'overview');
  const changeTab = (t: string) => { setTab(t); setParams(t === 'overview' ? {} : { tab: t }, { replace: true }); };
  useEffect(() => { const t = params.get('tab'); if (t) setTab(t); }, [params]);
  const [day, setDay] = useState(todayISO());
  const [search, setSearch] = useState('');
  const [now, setNow] = useState(new Date());
  const today = todayISO();
  const myToday = attendance.find((a) => a.employeeId === me?.id && a.date === today);
  const [regOpen, setRegOpen] = useState(false);
  const [regForm, setRegForm] = useState({ date: today, requestedIn: '09:30', requestedOut: '18:30', reason: '' });
  const [tsOpen, setTsOpen] = useState(false);
  const [tsForm, setTsForm] = useState({ weekStart: startOfWeek(today), project: '', task: '', mon: 8, tue: 8, wed: 8, thu: 8, fri: 8 });
  const [swapForm, setSwapForm] = useState({ partnerId: '', date: today, toShiftId: '', reason: '' });
  const [week, setWeek] = useState(() => rosters.slice().sort((a, b) => b.weekStart.localeCompare(a.weekStart))[0]?.weekStart || startOfWeek(today));
  const [holOpen, setHolOpen] = useState(false);
  const holidayYears = Array.from(new Set(holidays.map((h) => h.year))).sort();
  const [year, setYearLocal] = useState(holidayYears[0] || new Date().getFullYear());
  const [holForm, setHolForm] = useState({ name: '', date: today, type: 'Company', allLocations: true, locations: [] as string[] });

  const dayRecords = attendance.filter((a) => a.date === day && inScope(a.employeeId) && (!search || fullName(employees.find((e) => e.id === a.employeeId) || { firstName: '', lastName: '' }).toLowerCase().includes(search.toLowerCase())));
  const myMonth = useMemo(() => {
    const ym = today.slice(0, 7);
    const rows = attendance.filter((a) => a.employeeId === me?.id && a.date.startsWith(ym));
    const present = rows.filter((a) => ['Present', 'Remote', 'Regularized', 'Half Day'].includes(a.status)).length;
    const totalHours = rows.reduce((x, a) => x + a.workHours, 0);
    const ot = rows.reduce((x, a) => x + a.overtimeMins, 0);
    return { rows: rows.sort((a, b) => b.date.localeCompare(a.date)), present, totalHours, ot, late: rows.filter((a) => a.flags.includes('Late')).length };
  }, [attendance, me, today]);
  const myRecent = attendance.filter((a) => a.employeeId === me?.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14);
  const myRegs = regularizations.filter((r) => (isHr ? true : isManager ? teamIds.includes(r.employeeId) : r.employeeId === me?.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const myTs = timesheets.filter((t) => (isHr ? true : isManager ? teamIds.includes(t.employeeId) : t.employeeId === me?.id)).sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  const mySwaps = swaps.filter((s) => isHr || teamIds.includes(s.requesterId) || teamIds.includes(s.partnerId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const weekRosters = rosters.filter((r) => r.weekStart === week);
  const weekOptions = Array.from(new Set(rosters.map((r) => r.weekStart))).sort().reverse();
  const pendingRegs = myRegs.filter((r) => r.status === 'Pending' && (isHr || canApprove));
  const pendingTs = myTs.filter((t) => t.status === 'Submitted' && canApprove);

  const exportRows = () => dayRecords.map((a) => { const e = employees.find((x) => x.id === a.employeeId); return [a.date, e?.id || a.employeeId, e ? fullName(e) : '', departments.find((d) => d.id === e?.departmentId)?.name || '', a.punchIn || '—', a.punchOut || '—', a.workHours, a.overtimeMins, a.status, a.flags.join(', ')]; });
  const expHeaders = ['Date', 'Employee ID', 'Name', 'Department', 'Punch In', 'Punch Out', 'Hours', 'OT (min)', 'Status', 'Flags'];
  const exportReport = (type: 'csv' | 'xlsx' | 'pdf') => {
    if (type === 'csv') exportCSV(`attendance_${day}`, expHeaders, exportRows());
    else if (type === 'xlsx') exportXLSX(`attendance_${day}`, [{ name: 'Attendance', headers: expHeaders, rows: exportRows() }]);
    else exportTablePDF({ filename: `attendance_${day}.pdf`, title: 'Attendance Register', subtitle: day, headers: expHeaders, rows: exportRows(), company: settings.companyName });
    toast(`Attendance register exported (${type.toUpperCase()}).`, 'success');
  };

  const shiftName = (id: string) => shifts.find((s) => s.id === id)?.name || id;
  const submitReg = () => { if (!regForm.reason.trim()) { toast('Enter a reason for regularization.', 'error'); return; } const res = addRegularization(regForm); toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) setRegOpen(false); };
  const submitTs = (submit: boolean) => {
    if (!tsForm.project.trim() || !tsForm.task.trim()) { toast('Project and task are required.', 'error'); return; }
    createTimesheet(tsForm, submit); toast(submit ? 'Timesheet submitted to your manager.' : 'Timesheet saved as draft.', 'success'); setTsOpen(false);
  };
  const submitSwap = () => { if (!swapForm.partnerId || !swapForm.toShiftId) { toast('Choose a colleague and a new shift.', 'error'); return; } const res = requestShiftSwap(swapForm); toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) setSwapForm({ partnerId: '', date: today, toShiftId: '', reason: '' }); };
  const submitHoliday = () => { if (!holForm.name.trim()) { toast('Holiday name is required.', 'error'); return; } addHoliday({ name: holForm.name.trim(), date: holForm.date, type: holForm.type as 'National' | 'Regional' | 'Optional' | 'Company', locations: holForm.allLocations ? 'all' : holForm.locations.length ? holForm.locations : 'all' }); toast('Holiday added to the calendar.', 'success'); setHolOpen(false); setHolForm({ ...holForm, name: '' }); };

  return (
    <div>
      <PageHeader eyebrow="Time & pay" title="Time & attendance" subtitle="Web and mobile clock-in, shifts and rosters, timesheets, regularization, overtime, holidays and exportable attendance registers."
        actions={<Button variant="secondary" icon={RefreshCw} onClick={() => { setNow(new Date()); toast('Attendance view refreshed.', 'info'); }}>Refresh</Button>} />

      <Tabs className="mb-5" active={tab} onChange={changeTab} tabs={[{ id: 'overview', label: 'Overview' }, { id: 'shifts', label: 'Shifts & roster' }, { id: 'timesheets', label: 'Timesheets' }, { id: 'regularization', label: `Regularization${pendingRegs.length ? ` (${pendingRegs.length})` : ''}` }, { id: 'reports', label: 'Reports' }, { id: 'holidays', label: 'Holidays' }]} />

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="flex flex-col justify-between p-5">
              <div><p className="text-[10px] font-bold uppercase tracking-[0.1em] text-ink-400">Today · {fmtDate(today)}</p><p className="mt-1 font-display text-2xl font-bold text-ink-900">{now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</p></div>
              <div className="mt-3 flex flex-wrap gap-2">
                {myToday?.punchIn && !myToday.punchOut ? <Button size="sm" variant="danger" icon={Clock} onClick={() => { const r = clockOut(); toast(r.message, r.ok ? 'success' : 'error'); }}>Clock out</Button> : <Button size="sm" icon={Clock} disabled={!!myToday?.punchIn} onClick={() => { const r = clockIn(); toast(r.message, r.ok ? 'success' : 'error'); }}>{myToday?.punchOut ? 'Clocked out' : 'Clock in'}</Button>}
                {myToday && <span className="self-center text-[11px] text-ink-500">{myToday.punchIn ? `In ${myToday.punchIn}` : 'Not clocked in'}{myToday.punchOut ? ` · Out ${myToday.punchOut}` : ''}</span>}
              </div>
            </Card>
            <StatCard label="Days present this month" value={myMonth.present} icon={UserCheck} hint={`${myMonth.late} late arrivals`} tone="success" />
            <StatCard label="Hours logged this month" value={`${myMonth.totalHours.toFixed(1)}h`} icon={Timer} hint={`Daily limit ${settings.dailyHourLimit}h`} tone="brand" />
            <StatCard label="Overtime this month" value={`${Math.round(myMonth.ot / 60 * 10) / 10}h`} icon={Clock} hint={`Paid at ${settings.overtimeMultiplier}× after approval`} tone="purple" />
          </div>

          {pendingRegs.length > 0 && <InfoBanner tone="warning" icon={AlertTriangle} title={`${pendingRegs.length} attendance regularization request${pendingRegs.length === 1 ? '' : 's'} awaiting your review`}>Open the Regularization tab to approve or reject with one click.</InfoBanner>}

          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-bold text-ink-900">My last 14 attendance days</h3><Badge tone="neutral">Source: Web / Mobile</Badge></div>
              {!myRecent.length ? <p className="text-xs text-ink-500">No attendance records yet. Clock in to create today's record.</p> : (
                <div className="max-h-[380px] overflow-auto"><table className="table-base"><thead><tr><th>Date</th><th>In</th><th>Out</th><th>Hours</th><th>Status</th></tr></thead><tbody>
                  {myRecent.map((a) => (
                    <tr key={a.id}><td className="text-xs text-ink-700">{fmtDate(a.date)}</td><td className="text-xs">{a.punchIn || '—'}</td><td className="text-xs">{a.punchOut || '—'}</td><td className="text-xs font-semibold">{a.workHours}h</td><td><Badge tone={a.status === 'Absent' ? 'danger' : a.status === 'On Leave' ? 'info' : a.flags.length ? 'warning' : 'success'}>{a.status}</Badge>{a.flags.length > 0 && <span className="ml-1 text-[10px] text-amber-600">{a.flags.join(', ')}</span>}</td></tr>
                  ))}
                </tbody></table></div>
              )}
            </Card>
            <Card className="p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold text-ink-900">{isHr || isManager ? 'Team attendance' : 'Company attendance'} on</h3><Input type="date" value={day} onChange={(e) => setDay(e.target.value)} className="h-9 w-auto py-0 text-xs" /></div>
              <div className="mb-3"><SearchInput value={search} onChange={setSearch} placeholder="Search employee..." /></div>
              {!dayRecords.length ? <p className="py-6 text-center text-xs text-ink-500">No attendance records for this date in your scope.</p> : (
                <div className="max-h-[320px] overflow-auto"><table className="table-base"><thead><tr><th>Employee</th><th>In / Out</th><th>Hours</th><th>Status</th></tr></thead><tbody>
                  {dayRecords.slice(0, 60).map((a) => { const e = employees.find((x) => x.id === a.employeeId); return <tr key={a.id}><td><div className="flex items-center gap-2"><Avatar employee={e} size="xs" /><span className="text-xs font-semibold text-ink-800">{e ? fullName(e) : a.employeeId}</span></div></td><td className="text-xs text-ink-600">{a.punchIn || '—'} – {a.punchOut || '—'}</td><td className="text-xs font-semibold">{a.workHours}h</td><td><Badge tone={a.status === 'Absent' ? 'danger' : a.status === 'On Leave' ? 'info' : a.flags.length ? 'warning' : 'success'}>{a.status}</Badge></td></tr>; })}
                </tbody></table></div>
              )}
            </Card>
          </div>
        </div>
      )}

      {tab === 'shifts' && (
        <div className="grid gap-5 xl:grid-cols-3">
          <Card className="overflow-hidden xl:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Weekly roster</h3><Select value={week} onChange={(e) => setWeek(e.target.value)} className="h-9 w-auto py-0 text-xs">{weekOptions.map((w) => <option key={w} value={w}>Week of {fmtDate(w)}</option>)}</Select></div>
            {!weekRosters.length ? <EmptyState icon={CalendarCheck} title="No roster published for this week" description="Choose another week from the selector." /> : (
              <div className="overflow-x-auto"><table className="table-base min-w-[640px]"><thead><tr><th>Employee</th><th>Shift</th><th>Mon</th><th>Tue</th><th>Wed</th><th>Thu</th><th>Fri</th><th>Sat</th><th>Sun</th></tr></thead><tbody>
                {weekRosters.map((r) => { const e = employees.find((x) => x.id === r.employeeId); return <tr key={r.id}><td><div className="flex items-center gap-2"><Avatar employee={e} size="xs" /><span className="text-xs font-semibold text-ink-800">{e ? fullName(e) : r.employeeId}</span></div></td><td><Badge tone="brand">{shifts.find((s) => s.id === r.shiftId)?.name || r.shiftId}</Badge></td>{[...r.days, 'Off'].slice(0, 7).map((d, i) => <td key={i}><span className={cn('inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold', d === 'Off' ? 'bg-ink-100 text-ink-500' : 'bg-brand-50 text-brand-700')}>{d}</span></td>)}</tr>; })}
              </tbody></table></div>
            )}
            <div className="border-t border-ink-100 p-4"><h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-400">Shift timings & grace periods</h4><div className="flex flex-wrap gap-2">{shifts.map((s) => <div key={s.id} className="flex items-center gap-2 rounded-xl border border-ink-200 px-3 py-1.5 text-[11px]"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} /><b className="text-ink-800">{s.name}</b><span className="text-ink-500">{s.startTime}–{s.endTime} · grace {s.graceMinutes} min</span></div>)}</div></div>
          </Card>
          <div className="space-y-5">
            <Card className="p-5">
              <h3 className="text-sm font-bold text-ink-900">Request a shift swap</h3>
              <p className="mb-3 text-[11px] text-ink-500">Swap your shift with a colleague. It updates the roster once your manager approves.</p>
              <div className="space-y-3">
                <Field label="Swap with"><Select value={swapForm.partnerId} onChange={(e) => setSwapForm({ ...swapForm, partnerId: e.target.value })}><option value="">Select colleague</option>{employees.filter((e) => e.id !== me?.id && e.status !== 'Terminated' && (isHr || teamIds.includes(e.id))).map((e) => <option key={e.id} value={e.id}>{fullName(e)} — {e.designation}</option>)}</Select></Field>
                <div className="grid grid-cols-2 gap-3"><Field label="Date"><Input type="date" value={swapForm.date} onChange={(e) => setSwapForm({ ...swapForm, date: e.target.value })} /></Field><Field label="New shift"><Select value={swapForm.toShiftId} onChange={(e) => setSwapForm({ ...swapForm, toShiftId: e.target.value })}><option value="">Select shift</option>{shifts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field></div>
                <Field label="Reason"><Input value={swapForm.reason} onChange={(e) => setSwapForm({ ...swapForm, reason: e.target.value })} placeholder="Optional note" /></Field>
                <Button size="sm" className="w-full" onClick={submitSwap}>Send swap request</Button>
              </div>
            </Card>
            <Card className="p-5">
              <h3 className="mb-3 text-sm font-bold text-ink-900">Swap requests</h3>
              {!mySwaps.length ? <p className="text-xs text-ink-500">No swap requests yet.</p> : <div className="space-y-2.5">{mySwaps.slice(0, 6).map((s: ShiftSwapRequest) => { const req = employees.find((e) => e.id === s.requesterId); const par = employees.find((e) => e.id === s.partnerId); return (
                <div key={s.id} className="rounded-xl border border-ink-100 p-3"><div className="flex items-start justify-between gap-2"><p className="text-[11px] font-bold text-ink-800">{req ? fullName(req) : s.requesterId} ⇄ {par ? fullName(par) : s.partnerId}</p><Badge tone={s.status === 'Approved' ? 'success' : s.status === 'Rejected' ? 'danger' : 'warning'}>{s.status}</Badge></div><p className="mt-1 text-[11px] text-ink-500">{fmtDate(s.date)} · {shiftName(s.fromShiftId)} → {shiftName(s.toShiftId)}{s.reason ? ` · ${s.reason}` : ''}</p>{s.status === 'Pending' && canApprove && (isHr || teamIds.includes(s.partnerId) || teamIds.includes(s.requesterId)) && <div className="mt-2 flex gap-2"><Button size="xs" onClick={() => { reviewShiftSwap(s.id, 'Approved'); toast('Swap approved and roster updated.', 'success'); }}>Approve</Button><Button size="xs" variant="secondary" onClick={() => { reviewShiftSwap(s.id, 'Rejected'); toast('Swap rejected.', 'info'); }}>Reject</Button></div>}</div>
              ); })}</div>}
            </Card>
          </div>
        </div>
      )}

      {tab === 'timesheets' && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 p-4"><div><h3 className="text-sm font-bold text-ink-900">Timesheets {isManager ? '· my team' : ''}</h3><p className="text-[11px] text-ink-500">Log weekly project hours. Approved timesheets feed project billing and overtime checks.</p></div><Button size="sm" icon={Plus} onClick={() => setTsOpen(true)}>New timesheet</Button></div>
          {!myTs.length ? <EmptyState icon={Timer} title="No timesheets yet" description="Create a weekly timesheet to log hours against projects and tasks." action={<Button size="sm" onClick={() => setTsOpen(true)}>New timesheet</Button>} /> : (
            <div className="overflow-x-auto"><table className="table-base min-w-[900px]"><thead><tr><th>Week</th><th>Employee</th><th>Project / Task</th><th>Mon</th><th>Tue</th><th>Wed</th><th>Thu</th><th>Fri</th><th>Total</th><th>Status</th><th className="text-right">Actions</th></tr></thead><tbody>
              {myTs.map((t: TimesheetEntry) => { const e = employees.find((x) => x.id === t.employeeId); const total = t.mon + t.tue + t.wed + t.thu + t.fri; const mine = t.employeeId === me?.id; return (
                <tr key={t.id}><td className="whitespace-nowrap text-xs font-semibold text-ink-800">{fmtDate(t.weekStart)}</td><td className="text-xs">{e ? fullName(e) : t.employeeId}</td><td><p className="text-xs font-medium text-ink-800">{t.project}</p><p className="text-[11px] text-ink-500">{t.task}</p></td>{DAY_KEYS.map((k) => <td key={k} className="text-xs">{t[k]}h</td>)}<td className="text-xs font-bold text-ink-900">{total}h</td><td><Badge tone={t.status === 'Approved' ? 'success' : t.status === 'Rejected' ? 'danger' : t.status === 'Submitted' ? 'warning' : 'neutral'}>{t.status}</Badge></td>
                  <td className="text-right"><div className="flex justify-end gap-1">{mine && t.status === 'Draft' && <Button size="xs" onClick={() => { submitTimesheet(t.id); toast('Timesheet submitted for approval.', 'success'); }}>Submit</Button>}{canApprove && t.status === 'Submitted' && !mine && <><Button size="xs" onClick={() => { reviewTimesheet(t.id, 'Approved'); toast('Timesheet approved.', 'success'); }}>Approve</Button><Button size="xs" variant="secondary" onClick={() => { reviewTimesheet(t.id, 'Rejected'); toast('Timesheet rejected and returned to the employee.', 'info'); }}>Reject</Button></>}</div></td></tr>
              ); })}
            </tbody></table></div>
          )}
        </Card>
      )}

      {tab === 'regularization' && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 p-4"><div><h3 className="text-sm font-bold text-ink-900">Attendance regularization requests</h3><p className="text-[11px] text-ink-500">Fix missed punches or late marks. Approved requests update attendance and notify payroll for overtime.</p></div><Button size="sm" icon={Plus} onClick={() => setRegOpen(true)}>Request regularization</Button></div>
          {!myRegs.length ? <EmptyState icon={AlertTriangle} title="No regularization requests" description="Missed a punch? Raise a request with the correct in/out time and a reason." /> : (
            <div className="overflow-x-auto"><table className="table-base min-w-[860px]"><thead><tr><th>Employee</th><th>Date</th><th>Requested In / Out</th><th>Reason</th><th>Status</th><th className="text-right">Action</th></tr></thead><tbody>
              {myRegs.map((r) => { const e = employees.find((x) => x.id === r.employeeId); return <tr key={r.id}><td><div className="flex items-center gap-2"><Avatar employee={e} size="xs" /><span className="text-xs font-semibold text-ink-800">{e ? fullName(e) : r.employeeId}</span></div></td><td className="text-xs text-ink-700">{fmtDate(r.date)}</td><td className="text-xs">{r.requestedIn} – {r.requestedOut}</td><td className="max-w-[240px] truncate text-xs text-ink-600">{r.reason}</td><td><Badge tone={r.status === 'Approved' ? 'success' : r.status === 'Rejected' ? 'danger' : 'warning'}>{r.status}</Badge></td><td className="text-right">{r.status === 'Pending' && canApprove && (isHr || teamIds.includes(r.employeeId)) && <div className="flex justify-end gap-1"><Button size="xs" onClick={() => { reviewRegularization(r.id, 'Approved'); toast('Regularization approved. Attendance record updated.', 'success'); }}>Approve</Button><Button size="xs" variant="secondary" onClick={() => { reviewRegularization(r.id, 'Rejected'); toast('Regularization rejected.', 'info'); }}>Reject</Button></div>}</td></tr>; })}
            </tbody></table></div>
          )}
        </Card>
      )}

      {tab === 'reports' && (() => {
        const ym = today.slice(0, 7);
        const monthRows = attendance.filter((a) => a.date.startsWith(ym) && inScope(a.employeeId));
        const byDept = departments.map((d) => { const emps = employees.filter((e) => e.departmentId === d.id && (isHr || teamIds.includes(e.id))); const recs = monthRows.filter((a) => emps.some((e) => e.id === a.employeeId)); const present = recs.filter((a) => a.status !== 'Absent' && a.status !== 'On Leave').length; return { dept: d.name, headcount: emps.length, present, absent: recs.filter((a) => a.status === 'Absent').length, late: recs.filter((a) => a.flags.includes('Late')).length, hours: Math.round(recs.reduce((x, a) => x + a.workHours, 0)) }; }).filter((r) => r.headcount > 0);
        const exceptions = monthRows.filter((a) => a.flags.length > 0 || a.status === 'Absent');
        const headers = ['Department', 'Headcount', 'Present records', 'Absent', 'Late arrivals', 'Hours logged'];
        return (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label="Records this month" value={monthRows.length} icon={FileSpreadsheet} hint="In your scope" tone="brand" />
              <StatCard label="Exceptions" value={exceptions.length} icon={AlertTriangle} hint="Late, missing punch or absent" tone={exceptions.length ? 'warning' : 'success'} />
              <StatCard label="Avg hours / record" value={`${monthRows.length ? (monthRows.reduce((x, a) => x + a.workHours, 0) / monthRows.length).toFixed(1) : '0'}h`} icon={Clock} hint="Across present days" tone="info" />
            </div>
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Monthly department summary · {ym}</h3><div className="flex gap-2"><Button size="sm" variant="secondary" icon={Download} onClick={() => exportReport('csv')}>CSV</Button><Button size="sm" variant="secondary" icon={FileSpreadsheet} onClick={() => exportReport('xlsx')}>XLSX</Button><Button size="sm" variant="secondary" icon={Download} onClick={() => exportReport('pdf')}>PDF</Button></div></div>
              <div className="overflow-x-auto"><table className="table-base"><thead><tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{byDept.map((r) => <tr key={r.dept}><td className="text-xs font-semibold text-ink-800">{r.dept}</td><td className="text-xs">{r.headcount}</td><td className="text-xs">{r.present}</td><td className="text-xs">{r.absent}</td><td className="text-xs">{r.late}</td><td className="text-xs">{r.hours}h</td></tr>)}</tbody></table></div>
            </Card>
            <Card className="overflow-hidden">
              <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Exception log</h3><p className="text-[11px] text-ink-500">Late arrivals, missing punches, early exits and absences this month.</p></div>
              {!exceptions.length ? <p className="p-5 text-xs text-ink-500">No exceptions this month.</p> : <div className="max-h-[360px] overflow-auto"><table className="table-base"><thead><tr><th>Date</th><th>Employee</th><th>Status</th><th>Flags</th><th>In / Out</th></tr></thead><tbody>{exceptions.slice(0, 80).map((a) => { const e = employees.find((x) => x.id === a.employeeId); return <tr key={a.id}><td className="text-xs">{fmtDate(a.date)}</td><td className="text-xs font-semibold text-ink-800">{e ? fullName(e) : a.employeeId}</td><td><Badge tone={a.status === 'Absent' ? 'danger' : 'warning'}>{a.status}</Badge></td><td className="text-xs text-ink-600">{a.flags.join(', ') || '—'}</td><td className="text-xs">{a.punchIn || '—'} – {a.punchOut || '—'}</td></tr>; })}</tbody></table></div>}
            </Card>
          </div>
        );
      })()}

      {tab === 'holidays' && (() => {
        const years = holidayYears;
        const list = holidays.filter((h) => h.year === year).sort((a, b) => a.date.localeCompare(b.date));
        return (
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 p-4"><div><h3 className="text-sm font-bold text-ink-900">Holiday calendar</h3><p className="text-[11px] text-ink-500">National, regional, optional and company holidays. Leave and payroll calculations use this calendar.</p></div><div className="flex gap-2"><Select value={year} onChange={(e) => setYearLocal(Number(e.target.value))} className="h-9 w-auto py-0 text-xs">{years.map((y) => <option key={y} value={y}>{y}</option>)}</Select>{isHr && <Button size="sm" icon={Plus} onClick={() => setHolOpen(true)}>Add holiday</Button>}</div></div>
            <div className="overflow-x-auto"><table className="table-base"><thead><tr><th>Date</th><th>Day</th><th>Holiday</th><th>Type</th><th>Applies to</th></tr></thead><tbody>
              {list.map((h) => <tr key={h.id}><td className="text-xs font-semibold text-ink-800">{fmtDate(h.date)}</td><td className="text-xs text-ink-500">{new Date(h.date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short' })}</td><td className="text-xs font-medium text-ink-700">{h.name}</td><td><Badge tone={h.type === 'National' ? 'brand' : h.type === 'Optional' ? 'purple' : h.type === 'Regional' ? 'info' : 'neutral'}>{h.type}</Badge></td><td className="text-xs text-ink-500">{h.locations === 'all' ? 'All locations' : h.locations.join(', ')}</td></tr>)}
            </tbody></table></div>
          </Card>
        );
      })()}

      <Modal open={regOpen} onClose={() => setRegOpen(false)} title="Request attendance regularization" description="Use this when you missed a punch or your attendance shows the wrong time." size="md" footer={<><Button variant="secondary" onClick={() => setRegOpen(false)}>Cancel</Button><Button onClick={submitReg}>Submit request</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Date" required className="sm:col-span-2"><Input type="date" value={regForm.date} onChange={(e) => setRegForm({ ...regForm, date: e.target.value })} /></Field><Field label="Actual in time" required><Input type="time" value={regForm.requestedIn} onChange={(e) => setRegForm({ ...regForm, requestedIn: e.target.value })} /></Field><Field label="Actual out time" required><Input type="time" value={regForm.requestedOut} onChange={(e) => setRegForm({ ...regForm, requestedOut: e.target.value })} /></Field><Field label="Reason" required className="sm:col-span-2"><Textarea className="min-h-[70px]" value={regForm.reason} onChange={(e) => setRegForm({ ...regForm, reason: e.target.value })} placeholder="e.g. Forgot to punch out while visiting a client site" /></Field></div>
      </Modal>

      <Modal open={tsOpen} onClose={() => setTsOpen(false)} title="New weekly timesheet" description="Enter hours per day from Monday to Friday." size="lg" footer={<><Button variant="secondary" onClick={() => setTsOpen(false)}>Cancel</Button><Button variant="secondary" onClick={() => submitTs(false)}>Save draft</Button><Button onClick={() => submitTs(true)}>Save & submit</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Week starting (Monday)" required><Input type="date" value={tsForm.weekStart} onChange={(e) => setTsForm({ ...tsForm, weekStart: e.target.value })} /></Field><Field label="Project" required><Input value={tsForm.project} onChange={(e) => setTsForm({ ...tsForm, project: e.target.value })} placeholder="e.g. NovaHR Platform" /></Field><Field label="Task / activity" required className="sm:col-span-2"><Input value={tsForm.task} onChange={(e) => setTsForm({ ...tsForm, task: e.target.value })} placeholder="e.g. Payroll module QA" /></Field></div>
        <div className="mt-4 grid grid-cols-5 gap-2">{DAY_KEYS.map((k) => <Field key={k} label={k.toUpperCase()}><Input type="number" min={0} max={16} step={0.5} value={tsForm[k]} onChange={(e) => setTsForm({ ...tsForm, [k]: Number(e.target.value) })} /></Field>)}</div>
        <div className="mt-3 rounded-xl bg-ink-50 p-3 text-xs text-ink-600">Total: <b className="text-ink-900">{DAY_KEYS.reduce((a, k) => a + Number(tsForm[k] || 0), 0)} hours</b> {DAY_KEYS.reduce((a, k) => a + Number(tsForm[k] || 0), 0) > settings.weeklyHourLimit && <span className="ml-1 font-semibold text-amber-600">— above weekly limit of {settings.weeklyHourLimit}h, flagged for manager review.</span>}</div>
      </Modal>

      <Modal open={holOpen} onClose={() => setHolOpen(false)} title="Add holiday" size="md" footer={<><Button variant="secondary" onClick={() => setHolOpen(false)}>Cancel</Button><Button onClick={submitHoliday}>Add holiday</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Holiday name" required className="sm:col-span-2"><Input value={holForm.name} onChange={(e) => setHolForm({ ...holForm, name: e.target.value })} placeholder="e.g. Foundation Day" /></Field><Field label="Date" required><Input type="date" value={holForm.date} onChange={(e) => setHolForm({ ...holForm, date: e.target.value })} /></Field><Field label="Type"><Select value={holForm.type} onChange={(e) => setHolForm({ ...holForm, type: e.target.value })}>{['National', 'Regional', 'Optional', 'Company'].map((x) => <option key={x}>{x}</option>)}</Select></Field></div>
      </Modal>
    </div>
  );
}
