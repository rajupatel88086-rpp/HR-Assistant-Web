import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, Briefcase, Cake, CalendarDays, CalendarClock, CheckCircle2, Clock, Download, FileText, Gift,
  GraduationCap, LogIn, LogOut, Megaphone, PartyPopper, ReceiptText, ShieldAlert, Sparkles, Target, TrendingUp, UserCheck, Users, Wallet,
} from 'lucide-react';
import { useAppStore } from '../store';
import type { Employee, Role, UserAccount } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, InfoBanner, KeyValue, ProgressBar, SectionTitle, StatCard, statusTone, toast } from '../components/ui';
import { BarChart, DonutChart, FunnelBars, TrendChart } from '../components/charts';
import { addDays, fmtDate, fmtMins, fmtTime, fullName, greeting, inr, monthLabel, pct, todayISO, weekLabel } from '../lib/utils';
import { payslipPDF } from '../lib/exports';

export default function Dashboard() {
  const session = useAppStore((s) => s.session);
  const accounts = useAppStore((s) => s.accounts);
  const employees = useAppStore((s) => s.employees);
  const account = accounts.find((a) => a.id === session?.accountId);
  const emp = employees.find((e) => e.id === account?.employeeId);
  const navigate = useNavigate();
  if (!account || !emp) return null;
  const role = account.role;

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-600">{fmtDate(todayISO(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <h1 className="mt-1.5 font-display text-[26px] font-extrabold tracking-tight text-ink-900 sm:text-[32px]">{greeting()}, {emp.firstName} 👋</h1>
          <p className="mt-1.5 text-sm text-ink-500">Here is what needs your attention today at {useAppStore.getState().settings.companyName}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {role === 'employee' && <Button variant="secondary" icon={CalendarDays} onClick={() => navigate('/leave?apply=1')}>Apply for leave</Button>}
          {role === 'manager' && <Button variant="secondary" icon={CalendarDays} onClick={() => navigate('/leave')}>Team leave</Button>}
          {['super_admin', 'hr_admin'].includes(role) && <Button variant="secondary" icon={Users} onClick={() => navigate('/employees?new=1')}>Add employee</Button>}
          {role === 'payroll_officer' && <Button variant="secondary" icon={Wallet} onClick={() => navigate('/payroll')}>Open payroll</Button>}
          {role === 'recruiter' && <Button variant="secondary" icon={Briefcase} onClick={() => navigate('/recruitment')}>Open pipeline</Button>}
          <Button icon={Sparkles} onClick={() => navigate('/assistant')}>Ask Nova AI</Button>
        </div>
      </div>
      {role === 'employee' ? <EmployeeHome emp={emp} account={account} /> : role === 'manager' ? <ManagerHome emp={emp} /> : <OrgHome emp={emp} role={role} />}
    </div>
  );
}

/* ============================== Employee home ============================== */
function LiveClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 20000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div>
      <p className="font-display text-[38px] font-extrabold leading-none tracking-tight text-white sm:text-[46px]">
        {now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
      </p>
      <p className="mt-1.5 text-xs text-indigo-200/80">India Standard Time (IST)</p>
    </div>
  );
}

function EmployeeHome({ emp, account }: { emp: Employee; account: UserAccount }) {
  const navigate = useNavigate();
  const attendance = useAppStore((s) => s.attendance);
  const leaveTypes = useAppStore((s) => s.leaveTypes);
  const leaveBalances = useAppStore((s) => s.leaveBalances);
  const holidays = useAppStore((s) => s.holidays);
  const goals = useAppStore((s) => s.goals);
  const enrollments = useAppStore((s) => s.enrollments);
  const courses = useAppStore((s) => s.courses);
  const announcements = useAppStore((s) => s.announcements);
  const payrollRuns = useAppStore((s) => s.payrollRuns);
  const onboardingRecords = useAppStore((s) => s.onboardingRecords);
  const interviews = useAppStore((s) => s.interviews);
  const candidates = useAppStore((s) => s.candidates);
  const employees = useAppStore((s) => s.employees);
  const settings = useAppStore((s) => s.settings);
  const clockIn = useAppStore((s) => s.clockIn);
  const clockOut = useAppStore((s) => s.clockOut);

  const today = todayISO();
  const todayRec = attendance.find((a) => a.employeeId === emp.id && a.date === today);
  const policed = announcements.slice(0, 2);
  const myGoals = goals.filter((g) => g.ownerId === emp.id);
  const myEnrollments = enrollments
    .filter((e) => e.employeeId === emp.id && e.status !== 'Completed')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const onboarding = onboardingRecords.find((r) => r.employeeId === emp.id && r.status !== 'Completed');
  const lockedRuns = payrollRuns.filter((r) => r.status === 'Locked').sort((a, b) => b.month.localeCompare(a.month));
  const latestRun = lockedRuns[0];
  const latestSlip = latestRun?.payslips.find((p) => p.employeeId === emp.id);
  const upcomingHolidays = holidays.filter((h) => h.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 2);
  const myInterviews = interviews
    .filter((i) => i.status === 'Scheduled' && i.panelIds.includes(emp.id) && new Date(i.dateTime).getTime() >= Date.now() - 3600000)
    .sort((a, b) => a.dateTime.localeCompare(b.dateTime))
    .slice(0, 2);
  const selectedBalances = ['LT-AL', 'LT-SL', 'LT-CL', 'LT-WL'].map((id) => {
    const type = leaveTypes.find((t) => t.id === id)!;
    const bal = leaveBalances.find((b) => b.employeeId === emp.id && b.leaveTypeId === id);
    const available = bal ? bal.accrued + bal.carriedForward + bal.adjustment - bal.used : type.annualQuota;
    return { type, available, total: (bal?.accrued || type.annualQuota) + (bal?.carriedForward || 0) + (bal?.adjustment || 0) };
  });
  const pendingOnboarding = onboarding?.tasks.filter((t) => !t.completed) || [];

  return (
    <div className="space-y-5">
      {onboarding && (
        <Card className="flex flex-col gap-4 overflow-hidden border-brand-200/70 bg-gradient-to-r from-brand-50 via-white to-white p-5 sm:flex-row sm:items-center">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/25"><Sparkles className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-ink-900">Your onboarding is {pct(onboarding.tasks.filter((t) => t.completed).length, onboarding.tasks.length)}% complete</p>
            <p className="mt-0.5 truncate text-xs text-ink-500">Next up: {pendingOnboarding[0]?.title || 'You are all set!'} · {pendingOnboarding.length} task{pendingOnboarding.length === 1 ? '' : 's'} remaining</p>
            <ProgressBar value={pct(onboarding.tasks.filter((t) => t.completed).length, onboarding.tasks.length)} className="mt-2.5 max-w-md" color="#4f46e5" />
          </div>
          <Button variant="dark" size="sm" icon={ArrowRight} onClick={() => navigate('/workspace')}>Continue onboarding</Button>
        </Card>
      )}
      {myInterviews.length > 0 && (
        <InfoBanner tone="info" icon={CalendarClock} title="You are on an interview panel">
          {myInterviews.map((i) => {
            const c = candidates.find((x) => x.id === i.candidateId);
            return <p key={i.id} className="mt-0.5">{i.round} with <b>{c?.name}</b> — {fmtDate(i.dateTime, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}. Submit your scorecard within 24 hours.</p>;
          })}
        </InfoBanner>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <section className="hero-mesh relative overflow-hidden rounded-2xl p-6 text-white shadow-[var(--shadow-card)] sm:p-7">
            <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full border border-white/10" />
            <div className="pointer-events-none absolute -right-6 -top-8 h-36 w-36 rounded-full border border-white/10" />
            <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-indigo-200">Today · {fmtDate(today, { day: '2-digit', month: 'short' })}</span>
                  {todayRec?.status === 'On Leave' ? <Badge className="bg-white/10 text-white ring-white/20">On leave</Badge> : todayRec?.punchOut ? <Badge className="bg-emerald-400/15 text-emerald-200 ring-emerald-300/20">Day complete</Badge> : todayRec?.punchIn ? <Badge className="bg-amber-400/15 text-amber-200 ring-amber-300/20">Working now</Badge> : <Badge className="bg-white/10 text-white ring-white/20">Not clocked in</Badge>}
                </div>
                <div className="mt-3"><LiveClock /></div>
                <p className="mt-3 text-sm text-indigo-100/80">
                  {todayRec?.status === 'On Leave'
                    ? 'You are on approved leave today. Enjoy your time off.'
                    : todayRec?.punchIn
                      ? `Clocked in at ${fmtTime(todayRec.punchIn)}${todayRec.punchOut ? ` · Clocked out at ${fmtTime(todayRec.punchOut)}` : ''} · ${todayRec.workHours ? `${todayRec.workHours}h worked` : 'In progress'}`
                      : 'Start your day by clocking in. Your attendance goes straight to your manager’s dashboard.'}
                </p>
              </div>
              <div className="shrink-0">
                {todayRec?.status === 'On Leave' ? (
                  <span className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white"><CalendarDays className="h-4 w-4" /> On leave</span>
                ) : todayRec?.punchIn && !todayRec.punchOut ? (
                  <Button size="md" variant="secondary" icon={LogOut} className="h-12 rounded-xl px-5 text-sm" onClick={() => { const r = clockOut(); toast(r.message, r.ok ? 'success' : 'error'); }}>Clock out</Button>
                ) : todayRec?.punchOut ? (
                  <span className="inline-flex items-center gap-2 rounded-xl bg-emerald-400/15 px-4 py-2.5 text-sm font-semibold text-emerald-100"><CheckCircle2 className="h-4 w-4" /> See you tomorrow</span>
                ) : (
                  <Button size="md" icon={LogIn} className="h-12 rounded-xl bg-white px-5 text-sm text-brand-700 shadow-lg hover:bg-indigo-50" onClick={() => { const r = clockIn(); toast(r.message, r.ok ? 'success' : 'error'); }}>Clock in</Button>
                )}
              </div>
            </div>
          </section>

          <Card className="p-5">
            <SectionTitle title="Your goals" subtitle="H2 progress · check in at least once a month" action={<Button variant="ghost" size="sm" icon={ArrowRight} onClick={() => navigate('/performance?tab=goals')}>All goals</Button>} />
            {!myGoals.length ? (
              <EmptyState icon={Target} title="No goals assigned yet" description="Your manager will cascade goals to you from the company OKRs." />
            ) : (
              <div className="space-y-4">
                {myGoals.slice(0, 3).map((g) => (
                  <div key={g.id}>
                    <div className="mb-1.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink-800">{g.title}</p>
                        <p className="mt-0.5 text-[11px] text-ink-500">Target: {g.target} · Due {fmtDate(g.dueDate, { day: '2-digit', month: 'short' })}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge tone={statusTone(g.status)}>{g.status}</Badge>
                        <span className="w-9 text-right font-display text-sm font-bold text-ink-900">{g.progress}%</span>
                      </div>
                    </div>
                    <ProgressBar value={g.progress} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <SectionTitle title="Latest announcements" subtitle="What is happening across NovaOrbit" action={<Button variant="ghost" size="sm" icon={ArrowRight} onClick={() => navigate('/announcements')}>View all</Button>} />
            <div className="grid gap-3 sm:grid-cols-2">
              {policed.map((a) => (
                <button key={a.id} onClick={() => { useAppStore.getState().markAnnouncementRead(a.id); navigate('/announcements'); }} className="group rounded-xl border border-ink-200/80 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={a.category === 'Alert' ? 'danger' : a.category === 'Celebration' ? 'pink' : 'brand'}>{a.category}</Badge>
                    <span className="text-[10px] font-medium text-ink-400">{fmtDate(a.publishedAt, { day: '2-digit', month: 'short' })}</span>
                  </div>
                  <p className="mt-2.5 line-clamp-2 text-sm font-bold leading-snug text-ink-800 group-hover:text-brand-700">{a.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-500">{a.body.replace(/\n+/g, ' ')}</p>
                </button>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-5 lg:col-span-4">
          <Card className="p-5">
            <SectionTitle title="Leave balance" subtitle={`As of ${fmtDate(today)}`} action={<Button variant="ghost" size="sm" icon={ArrowRight} onClick={() => navigate('/leave')}>Apply</Button>} />
            <div className="space-y-4">
              {selectedBalances.map(({ type, available, total }) => (
                <div key={type.id}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink-700">{type.name}</span>
                    <span className="text-ink-500"><b className={available < 0 ? 'text-rose-600' : 'text-ink-900'}>{available}</b> / {total} days</span>
                  </div>
                  <ProgressBar value={total ? (available / total) * 100 : 0} color={type.color} size="sm" />
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <SectionTitle title="Latest payslip" subtitle={latestRun ? latestRun.periodLabel : 'No payslips yet'} />
            {latestRun && latestSlip ? (
              <>
                <p className="font-display text-[28px] font-extrabold leading-none text-ink-900">{inr(latestSlip.netPay)}</p>
                <p className="mt-1.5 text-xs text-ink-500">Net pay · credited by {fmtDate(latestRun.payDate, { day: '2-digit', month: 'short' })}</p>
                <div className="mt-4 flex gap-2">
                  <Button variant="secondary" size="sm" icon={Download} onClick={() => payslipPDF(emp, latestRun, latestSlip, settings)}>Download PDF</Button>
                  <Button variant="ghost" size="sm" onClick={() => navigate('/workspace?tab=pay')}>All payslips</Button>
                </div>
              </>
            ) : (
              <p className="text-xs text-ink-500">Your first payslip will appear here after payroll is processed.</p>
            )}
          </Card>

          <Card className="p-5">
            <SectionTitle title="Learning" subtitle="Assigned courses" action={<Button variant="ghost" size="sm" onClick={() => navigate('/learning')}>Open</Button>} />
            {!myEnrollments.length ? (
              <p className="flex items-center gap-2 text-xs text-emerald-700"><CheckCircle2 className="h-4 w-4" /> All assigned courses are complete. Well done!</p>
            ) : (
              <div className="space-y-3.5">
                {myEnrollments.slice(0, 3).map((en) => {
                  const c = courses.find((x) => x.id === en.courseId);
                  return (
                    <div key={en.id}>
                      <div className="mb-1 flex items-start justify-between gap-2">
                        <p className="line-clamp-1 text-xs font-semibold text-ink-800">{c?.title}</p>
                        <Badge tone={statusTone(en.status)}>{en.status}</Badge>
                      </div>
                      <ProgressBar value={en.progress} size="sm" />
                      <p className="mt-1 text-[10px] text-ink-400">Due {fmtDate(en.dueDate, { day: '2-digit', month: 'short' })} · {en.progress}% complete</p>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <SectionTitle title="Upcoming holidays" />
            <div className="space-y-3">
              {upcomingHolidays.map((h) => (
                <div key={h.id} className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <span className="text-[9px] font-bold uppercase">{fmtDate(h.date, { month: 'short' })}</span>
                    <span className="font-display text-sm font-extrabold leading-none">{fmtDate(h.date, { day: '2-digit' })}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink-800">{h.name}</p>
                    <p className="text-[10px] text-ink-500">{h.type} holiday · {fmtDate(h.date, { weekday: 'short' })}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

/* ============================== Celebrations ================================ */
function getCelebrations(employees: Employee[]) {
  const today = todayISO();
  const out: { emp: Employee; type: 'Birthday' | 'Work anniversary'; offset: number; years?: number }[] = [];
  for (let off = 0; off <= 7; off++) {
    const md = addDays(today, off).slice(5);
    for (const e of employees) {
      if (e.status === 'Terminated') continue;
      if (e.dob.slice(5) === md) out.push({ emp: e, type: 'Birthday', offset: off });
      if (e.joinDate.slice(5) === md && e.joinDate.slice(0, 4) !== today.slice(0, 4)) out.push({ emp: e, type: 'Work anniversary', offset: off, years: Number(today.slice(0, 4)) - Number(e.joinDate.slice(0, 4)) });
    }
  }
  return out.sort((a, b) => a.offset - b.offset);
}

/* =============================== Manager home ============================== */
function ManagerHome({ emp }: { emp: Employee }) {
  const navigate = useNavigate();
  const employees = useAppStore((s) => s.employees);
  const attendance = useAppStore((s) => s.attendance);
  const leaveRequests = useAppStore((s) => s.leaveRequests);
  const leaveTypes = useAppStore((s) => s.leaveTypes);
  const goals = useAppStore((s) => s.goals);
  const expenseClaims = useAppStore((s) => s.expenseClaims);
  const regularizationRequests = useAppStore((s) => s.regularizationRequests);
  const timesheets = useAppStore((s) => s.timesheets);
  const interviews = useAppStore((s) => s.interviews);
  const candidates = useAppStore((s) => s.candidates);
  const approveLeave = useAppStore((s) => s.approveLeave);
  const approveExpense = useAppStore((s) => s.approveExpense);
  const reviewRegularization = useAppStore((s) => s.reviewRegularization);
  const reviewTimesheet = useAppStore((s) => s.reviewTimesheet);

  const today = todayISO();
  const team = employees.filter((e) => e.managerId === emp.id && e.status !== 'Terminated');
  const teamIds = new Set(team.map((t) => t.id));
  const todayRecs = attendance.filter((a) => a.date === today && teamIds.has(a.employeeId));
  const presentToday = todayRecs.filter((a) => ['Present', 'Remote', 'Regularized', 'Half Day'].includes(a.status)).length;
  const onLeaveToday = todayRecs.filter((a) => a.status === 'On Leave').length;
  const pendingLeaves = leaveRequests.filter((r) => r.status === 'Pending Manager' && teamIds.has(r.employeeId));
  const pendingExpenses = expenseClaims.filter((c) => c.status === 'Pending Manager' && teamIds.has(c.employeeId));
  const pendingRegs = regularizationRequests.filter((r) => r.status === 'Pending' && teamIds.has(r.employeeId));
  const pendingTimesheets = timesheets.filter((t) => t.status === 'Submitted' && (t.managerId === emp.id || teamIds.has(t.employeeId)));
  const totalApprovals = pendingLeaves.length + pendingExpenses.length + pendingRegs.length + pendingTimesheets.length;

  const dates = Array.from(new Set(attendance.filter((a) => a.date <= today).map((a) => a.date))).sort().slice(-7);
  const trend = dates.map((date) => {
    const recs = attendance.filter((a) => a.date === date && teamIds.has(a.employeeId));
    return {
      day: fmtDate(date, { day: '2-digit', month: 'short' }),
      Present: recs.filter((a) => ['Present', 'Remote', 'Regularized', 'Half Day'].includes(a.status)).length,
      'On leave': recs.filter((a) => a.status === 'On Leave').length,
    };
  });
  const teamGoals = goals.filter((g) => g.ownerId === emp.id || teamIds.has(g.ownerId)).sort((a, b) => a.progress - b.progress);
  const celebrations = getCelebrations(team);
  const upcomingInterviews = interviews
    .filter((i) => i.status === 'Scheduled' && (i.panelIds.includes(emp.id) || i.panelIds.some((p) => teamIds.has(p))) && new Date(i.dateTime).getTime() >= Date.now() - 3600000)
    .sort((a, b) => a.dateTime.localeCompare(b.dateTime))
    .slice(0, 3);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Team members" value={team.length} icon={Users} hint="Direct reports" tone="brand" onClick={() => navigate('/employees')} />
        <StatCard label="Present today" value={`${presentToday}/${team.length}`} icon={UserCheck} hint={onLeaveToday ? `${onLeaveToday} on leave` : 'No one on leave today'} tone="success" />
        <StatCard label="Pending approvals" value={totalApprovals} icon={CheckCircle2} hint="Leave, expenses, timesheets, regularisation" tone={totalApprovals ? 'warning' : 'success'} />
        <StatCard label="Interviews in pipeline" value={upcomingInterviews.length ? `${upcomingInterviews.length} upcoming` : 'None'} icon={Briefcase} hint="Panels for your team" tone="info" onClick={() => navigate('/recruitment?tab=interviews')} />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <Card className="p-5">
            <SectionTitle title="Team attendance — last 7 working days" subtitle="Present includes office, remote and regularised attendance" />
            <TrendChart data={trend} xKey="day" series={[{ key: 'Present', color: '#4f46e5', name: 'Present' }, { key: 'On leave', color: '#f59e0b', name: 'On leave' }]} height={250} />
          </Card>

          <Card className="p-5">
            <SectionTitle title="Team goals" subtitle="Lowest progress first — check in with your team" action={<Button variant="ghost" size="sm" icon={ArrowRight} onClick={() => navigate('/performance?tab=goals')}>All goals</Button>} />
            {!teamGoals.length ? (
              <EmptyState icon={Target} title="No goals for your team yet" />
            ) : (
              <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                {teamGoals.slice(0, 6).map((g) => {
                  const owner = employees.find((e) => e.id === g.ownerId);
                  return (
                    <div key={g.id}>
                      <div className="mb-1.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink-800">{g.title}</p>
                          <p className="text-[11px] text-ink-500">{owner ? `${owner.firstName} ${owner.lastName}` : '—'} · {g.target}</p>
                        </div>
                        <Badge tone={statusTone(g.status)}>{g.status}</Badge>
                      </div>
                      <div className="flex items-center gap-2">
                        <ProgressBar value={g.progress} />
                        <span className="w-9 text-right text-xs font-bold text-ink-800">{g.progress}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <SectionTitle title="Upcoming interviews" subtitle="Your team is on these panels" action={<Button variant="ghost" size="sm" icon={ArrowRight} onClick={() => navigate('/recruitment?tab=interviews')}>All interviews</Button>} />
            {!upcomingInterviews.length ? (
              <p className="text-xs text-ink-500">No upcoming interviews for your team.</p>
            ) : (
              <div className="space-y-2.5">
                {upcomingInterviews.map((i) => {
                  const cand = candidates.find((c) => c.id === i.candidateId);
                  return (
                    <div key={i.id} className="flex items-center gap-3 rounded-xl border border-ink-200/70 bg-ink-50/40 p-3">
                      <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-white text-brand-700 ring-1 ring-ink-200">
                        <span className="text-[9px] font-bold uppercase">{fmtDate(i.dateTime, { month: 'short' })}</span>
                        <span className="font-display text-sm font-extrabold leading-none">{fmtDate(i.dateTime, { day: '2-digit' })}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink-800">{cand?.name} · {i.round}</p>
                        <p className="text-[11px] text-ink-500">{fmtDate(i.dateTime, { weekday: 'short', hour: '2-digit', minute: '2-digit' })} · {i.mode} · {i.panelIds.length} panel member(s)</p>
                      </div>
                      <Badge tone="info">{i.calendarSynced ? 'Calendar synced' : 'Scheduled'}</Badge>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-5 lg:col-span-4">
          <Card className="p-5">
            <SectionTitle title="Needs your approval" subtitle={totalApprovals ? `${totalApprovals} item${totalApprovals === 1 ? '' : 's'} waiting` : 'You are all caught up'} action={totalApprovals > 0 ? <Badge tone="warning">{totalApprovals}</Badge> : undefined} />
            <div className="space-y-2.5">
              {pendingLeaves.slice(0, 3).map((r) => {
                const person = employees.find((e) => e.id === r.employeeId);
                const type = leaveTypes.find((t) => t.id === r.leaveTypeId);
                return (
                  <div key={r.id} className="rounded-xl border border-ink-200/70 p-3">
                    <div className="flex items-start gap-2.5">
                      <Avatar employee={person} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-ink-800">{person?.firstName} {person?.lastName} · {type?.name}</p>
                        <p className="mt-0.5 text-[11px] text-ink-500">{fmtDate(r.startDate, { day: '2-digit', month: 'short' })} – {fmtDate(r.endDate, { day: '2-digit', month: 'short' })} · {r.durationDays} day(s)</p>
                      </div>
                      <Button size="xs" onClick={() => { const res = approveLeave(r.id); toast(res.message, res.ok ? 'success' : 'error'); }}>Approve</Button>
                    </div>
                    <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-ink-500">“{r.reason}”</p>
                  </div>
                );
              })}
              {pendingExpenses.slice(0, 2).map((c) => {
                const person = employees.find((e) => e.id === c.employeeId);
                return (
                  <div key={c.id} className="flex items-center gap-2.5 rounded-xl border border-ink-200/70 p-3">
                    <Avatar employee={person} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-ink-800">{person?.firstName} · {c.category} {c.policyException && <span className="text-rose-600">(exception)</span>}</p>
                      <p className="text-[11px] text-ink-500">{inr(c.amount)} · {c.title}</p>
                    </div>
                    <Button size="xs" onClick={() => { const res = approveExpense(c.id); toast(res.message, res.ok ? 'success' : 'error'); }}>Approve</Button>
                  </div>
                );
              })}
              {pendingTimesheets.length > 0 && (
                <div className="flex items-center gap-3 rounded-xl border border-ink-200/70 bg-ink-50/50 p-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-brand-600 ring-1 ring-ink-200"><Clock className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-ink-800">{pendingTimesheets.length} timesheet{pendingTimesheets.length === 1 ? '' : 's'} to review</p>
                    <p className="text-[11px] text-ink-500">Week of {fmtDate(pendingTimesheets[0].weekStart, { day: '2-digit', month: 'short' })}</p>
                  </div>
                  <Button size="xs" variant="secondary" onClick={() => { reviewTimesheet(pendingTimesheets[0].id, 'Approved'); toast('Timesheet approved.', 'success'); }}>Approve</Button>
                </div>
              )}
              {pendingRegs.length > 0 && (
                <div className="flex items-center gap-3 rounded-xl border border-ink-200/70 bg-ink-50/50 p-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-amber-600 ring-1 ring-ink-200"><CalendarClock className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-ink-800">{pendingRegs.length} attendance regularisation{pendingRegs.length === 1 ? '' : 's'}</p>
                    <p className="text-[11px] text-ink-500">Pending your review</p>
                  </div>
                  <Button size="xs" variant="secondary" onClick={() => { reviewRegularization(pendingRegs[0].id, 'Approved'); toast('Regularisation approved.', 'success'); }}>Approve</Button>
                </div>
              )}
              {totalApprovals === 0 && (
                <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Nothing is waiting for you. Great job staying on top of approvals.</div>
              )}
            </div>
            {totalApprovals > 0 && (
              <div className="mt-3 flex gap-2">
                <Button variant="secondary" size="sm" className="flex-1" onClick={() => navigate('/leave')}>Leave</Button>
                <Button variant="secondary" size="sm" className="flex-1" onClick={() => navigate('/expenses')}>Expenses</Button>
                <Button variant="secondary" size="sm" className="flex-1" onClick={() => navigate('/attendance?tab=timesheets')}>Timesheets</Button>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <SectionTitle title="Celebrations this week" subtitle="Birthdays and work anniversaries" />
            {!celebrations.length ? (
              <p className="text-xs text-ink-500">No birthdays or anniversaries in your team this week.</p>
            ) : (
              <div className="space-y-3">
                {celebrations.slice(0, 5).map((c) => (
                  <div key={`${c.emp.id}-${c.type}`} className="flex items-center gap-3">
                    <Avatar employee={c.emp} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-ink-800">{c.emp.firstName} {c.emp.lastName}</p>
                      <p className="text-[11px] text-ink-500">{c.type === 'Birthday' ? 'Birthday' : `${c.years} year${c.years === 1 ? '' : 's'} at NovaOrbit`} · {c.offset === 0 ? 'Today' : c.offset === 1 ? 'Tomorrow' : fmtDate(addDays(todayISO(), c.offset), { day: '2-digit', month: 'short' })}</p>
                    </div>
                    {c.type === 'Birthday' ? <Cake className="h-4 w-4 text-pink-500" /> : <PartyPopper className="h-4 w-4 text-amber-500" />}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

/* ================================ Org home ================================= */
function OrgHome({ emp, role }: { emp: Employee; role: Role }) {
  const navigate = useNavigate();
  const employees = useAppStore((s) => s.employees);
  const departments = useAppStore((s) => s.departments);
  const attendance = useAppStore((s) => s.attendance);
  const leaveRequests = useAppStore((s) => s.leaveRequests);
  const leaveTypes = useAppStore((s) => s.leaveTypes);
  const payrollRuns = useAppStore((s) => s.payrollRuns);
  const candidates = useAppStore((s) => s.candidates);
  const requisitions = useAppStore((s) => s.requisitions);
  const complianceItems = useAppStore((s) => s.complianceItems);
  const recruitmentStages = useAppStore((s) => s.recruitmentStages);
  const settings = useAppStore((s) => s.settings);
  const approveLeave = useAppStore((s) => s.approveLeave);

  const today = todayISO();
  const active = employees.filter((e) => e.status !== 'Terminated');
  const todayRecs = attendance.filter((a) => a.date === today);
  const presentToday = todayRecs.filter((a) => ['Present', 'Remote', 'Regularized', 'Half Day'].includes(a.status)).length;
  const onLeaveToday = todayRecs.filter((a) => a.status === 'On Leave').length;
  const openReqs = requisitions.filter((r) => r.status === 'Open');
  const lockedRuns = payrollRuns.filter((r) => r.status === 'Locked').sort((a, b) => b.month.localeCompare(a.month));
  const latestRun = lockedRuns[0];
  const sortedRuns = [...payrollRuns].sort((a, b) => a.month.localeCompare(b.month));
  const currentRun = sortedRuns[sortedRuns.length - 1];
  const leavers = employees.filter((e) => e.status === 'Terminated' && e.exitDate && addDays(today, -365) <= e.exitDate);
  const attrition = pct(leavers.length, active.length + leavers.length);
  const pendingHR = leaveRequests.filter((r) => r.status === 'Pending HR');
  const isHr = ['super_admin', 'hr_admin'].includes(role);

  const deptData = departments
    .map((d) => ({ name: d.name.replace(' & ', ' & '), value: active.filter((e) => e.departmentId === d.id).length, color: d.color }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value);
  const deptTop = deptData.slice(0, 6);
  const otherCount = deptData.slice(6).reduce((a, b) => a + b.value, 0);
  if (otherCount) deptTop.push({ name: 'Others', value: otherCount, color: '#94a3b8' });

  const dates = Array.from(new Set(attendance.filter((a) => a.date <= today).map((a) => a.date))).sort().slice(-7);
  const trend = dates.map((date) => {
    const recs = attendance.filter((a) => a.date === date);
    return {
      day: fmtDate(date, { day: '2-digit', month: 'short' }),
      Present: recs.filter((a) => ['Present', 'Remote', 'Regularized', 'Half Day'].includes(a.status)).length,
      'On leave': recs.filter((a) => a.status === 'On Leave').length,
    };
  });
  const funnel = recruitmentStages.map((stage, i) => ({ label: stage, value: candidates.filter((c) => c.stage === stage).length, color: ['#a5b4fc', '#818cf8', '#6366f1', '#4f46e5', '#10b981'][i % 5] }));
  const payrollTrend = sortedRuns.map((r) => ({ month: monthLabel(r.month, true), 'Net payroll': Math.round(r.totalNet / 100000), 'Employer cost': Math.round(r.totalEmployerCost / 100000) }));
  const alerts = complianceItems
    .filter((c) => c.status === 'Overdue' || c.status === 'Due Soon')
    .sort((a, b) => (a.status === 'Overdue' ? -1 : 1) - (b.status === 'Overdue' ? -1 : 1) || a.dueDate.localeCompare(b.dueDate))
    .slice(0, 4);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Active headcount" value={active.length} icon={Users} hint={`${active.filter((e) => e.status === 'Probation').length} on probation · ${active.filter((e) => e.status === 'Notice Period').length} in notice`} tone="brand" onClick={() => navigate('/employees')} />
        <StatCard label="Present today" value={presentToday} icon={UserCheck} hint={`${onLeaveToday} on leave · ${Math.max(0, active.length - presentToday - onLeaveToday)} absent/off`} tone="success" />
        <StatCard label="Open roles" value={openReqs.length} icon={Briefcase} hint={`${openReqs.reduce((a, r) => a + r.openings, 0)} openings · ${candidates.filter((c) => ['Screening', 'Interview', 'Offer'].includes(c.stage)).length} in pipeline`} tone="info" onClick={() => navigate('/recruitment')} />
        <StatCard label="Latest net payroll" value={latestRun ? inr(latestRun.totalNet, true) : '—'} icon={Wallet} hint={latestRun ? `${latestRun.periodLabel} · ${latestRun.employeeCount} employees` : 'No locked run'} tone="purple" onClick={() => navigate('/payroll')} />
        <StatCard label="Attrition (12 months)" value={`${attrition}%`} icon={TrendingUp} hint={`${leavers.length} exits · ${settings.companyName}`} tone={attrition > 12 ? 'danger' : 'warning'} onClick={() => navigate('/analytics')} />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-4">
          <SectionTitle title="Headcount by department" subtitle={`${active.length} active employees`} />
          <DonutChart data={deptTop} centerValue={String(active.length)} centerLabel="employees" height={280} />
        </Card>
        <Card className="p-5 lg:col-span-8">
          <SectionTitle title="Attendance trend" subtitle="Last 7 working days · all active employees" action={<Button variant="ghost" size="sm" icon={ArrowRight} onClick={() => navigate('/attendance?tab=reports')}>Reports</Button>} />
          <TrendChart data={trend} xKey="day" series={[{ key: 'Present', color: '#4f46e5', name: 'Present' }, { key: 'On leave', color: '#f59e0b', name: 'On leave' }]} height={280} />
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-4">
          <SectionTitle title="Hiring funnel" subtitle="All active candidates" />
          <FunnelBars data={funnel} />
        </Card>
        <Card className="p-5 lg:col-span-4">
          <SectionTitle title="Payroll cost trend" subtitle="₹ in lakhs · employer cost vs net pay" />
          <BarChart data={payrollTrend} xKey="month" series={[{ key: 'Employer cost', color: '#c7d2fe' }, { key: 'Net payroll', color: '#4f46e5' }]} height={230} />
        </Card>
        <Card className="p-5 lg:col-span-4">
          <SectionTitle title="Payroll run status" subtitle={currentRun ? currentRun.periodLabel : 'No run yet'} action={<Button variant="ghost" size="sm" icon={ArrowRight} onClick={() => navigate('/payroll')}>Open</Button>} />
          {currentRun ? (
            <div>
              <div className="flex items-center justify-between">
                <Badge tone={statusTone(currentRun.status)} dot>{currentRun.status}</Badge>
                <span className="text-xs text-ink-500">Cut-off {fmtDate(currentRun.cutoffDate, { day: '2-digit', month: 'short' })}</span>
              </div>
              <p className="mt-4 font-display text-[28px] font-extrabold leading-none text-ink-900">{inr(currentRun.totalNet)}</p>
              <p className="mt-1.5 text-xs text-ink-500">Net payout for {currentRun.employeeCount} employees</p>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-ink-50 p-3"><dt className="text-ink-500">Gross earnings</dt><dd className="mt-1 font-bold text-ink-900">{inr(currentRun.totalGross)}</dd></div>
                <div className="rounded-xl bg-ink-50 p-3"><dt className="text-ink-500">Employer cost</dt><dd className="mt-1 font-bold text-ink-900">{inr(currentRun.totalEmployerCost)}</dd></div>
              </dl>
              {currentRun.status === 'Pending Approval' && role !== 'payroll_officer' && (
                <InfoBanner tone="warning" title="Awaiting your approval" className="mt-4">Review the draft and approve it from Payroll to maintain segregation of duties.</InfoBanner>
              )}
              {currentRun.status === 'Draft' && (
                <InfoBanner tone="info" title="Draft is being prepared" className="mt-4">The payroll team will submit it for approval before the cut-off.</InfoBanner>
              )}
            </div>
          ) : <EmptyState icon={Wallet} title="No payroll run yet" />}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-5">
          <SectionTitle title={isHr ? 'Leave requests awaiting HR' : 'Pending leave requests'} subtitle={pendingHR.length ? `${pendingHR.length} at HR validation stage` : 'Nothing pending at HR'} action={<Button variant="ghost" size="sm" icon={ArrowRight} onClick={() => navigate('/leave')}>Open leave</Button>} />
          {!pendingHR.length ? (
            <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-700"><CheckCircle2 className="h-4 w-4" /> HR leave queue is clear.</div>
          ) : (
            <div className="space-y-2.5">
              {pendingHR.slice(0, 4).map((r) => {
                const person = employees.find((e) => e.id === r.employeeId);
                const type = leaveTypes.find((t) => t.id === r.leaveTypeId);
                return (
                  <div key={r.id} className="flex items-center gap-3 rounded-xl border border-ink-200/70 p-3">
                    <Avatar employee={person} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-ink-800">{person?.firstName} {person?.lastName} · {type?.name}</p>
                      <p className="text-[11px] text-ink-500">{fmtDate(r.startDate, { day: '2-digit', month: 'short' })} – {fmtDate(r.endDate, { day: '2-digit', month: 'short' })} · {r.durationDays} day(s)</p>
                    </div>
                    {isHr ? (
                      <Button size="xs" onClick={() => { const res = approveLeave(r.id); toast(res.message, res.ok ? 'success' : 'error'); }}>Approve</Button>
                    ) : <Badge tone="warning">Pending HR</Badge>}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
        <Card className="p-5 lg:col-span-4">
          <SectionTitle title="Compliance watchlist" subtitle="Overdue and due within 7 days" action={<Button variant="ghost" size="sm" icon={ArrowRight} onClick={() => navigate('/compliance')}>Open</Button>} />
          {!alerts.length ? (
            <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-700"><ShieldAlert className="h-4 w-4" /> No overdue or due-soon items.</div>
          ) : (
            <div className="space-y-2.5">
              {alerts.map((a) => (
                <div key={a.id} className="flex items-start gap-3 rounded-xl border border-ink-200/70 p-3">
                  <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${a.status === 'Overdue' ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600'}`}><AlertTriangle className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-ink-800">{a.title}</p>
                    <p className="text-[11px] text-ink-500">Due {fmtDate(a.dueDate, { day: '2-digit', month: 'short' })} · {a.category}</p>
                  </div>
                  <Badge tone={a.status === 'Overdue' ? 'danger' : 'warning'}>{a.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card className="p-5 lg:col-span-3">
          <SectionTitle title="Quick actions" />
          <div className="space-y-2">
            {[
              { label: 'Run people analytics', icon: TrendingUp, path: '/analytics' },
              { label: 'Build a custom report', icon: FileText, path: '/reports' },
              { label: 'Review audit trail', icon: ShieldAlert, path: '/audit' },
              { label: 'Manage announcements', icon: Megaphone, path: '/announcements' },
            ].map((a) => (
              <button key={a.label} onClick={() => navigate(a.path)} className="flex w-full items-center gap-3 rounded-xl border border-ink-200/70 px-3 py-2.5 text-left text-xs font-semibold text-ink-700 transition hover:border-brand-200 hover:bg-brand-50/50 hover:text-brand-700">
                <a.icon className="h-4 w-4 text-brand-600" /> <span className="flex-1">{a.label}</span> <ArrowRight className="h-3.5 w-3.5 text-ink-400" />
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
