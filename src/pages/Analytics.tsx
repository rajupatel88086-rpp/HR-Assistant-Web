import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, BadgeIndianRupee, Download, FileSpreadsheet, FileText, TrendingUp, Users } from 'lucide-react';
import { useAppStore } from '../store';
import { BarChart, CHART_COLORS, DonutChart, FunnelBars, TrendChart } from '../components/charts';
import { Avatar, Badge, Button, Card, PageHeader, Select, StatCard, Tabs, toast } from '../components/ui';
import { exportCSV, exportTablePDF, exportXLSX } from '../lib/exports';
import { addDays, fmtDate, fullName, inr, tenureYears, todayISO } from '../lib/utils';

export default function Analytics() {
  const employees = useAppStore((s) => s.employees);
  const departments = useAppStore((s) => s.departments);
  const attendance = useAppStore((s) => s.attendance);
  const candidates = useAppStore((s) => s.candidates);
  const requisitions = useAppStore((s) => s.requisitions);
  const runs = useAppStore((s) => s.payrollRuns);
  const reviews = useAppStore((s) => s.reviews);
  const enrollments = useAppStore((s) => s.enrollments);
  const settings = useAppStore((s) => s.settings);
  const [tab, setTab] = useState('overview');
  const [deptFilter, setDeptFilter] = useState('all');

  const active = employees.filter((e) => e.status !== 'Terminated');
  const scoped = active.filter((e) => deptFilter === 'all' || e.departmentId === deptFilter);
  const term = employees.filter((e) => e.status === 'Terminated');
  const attrition = employees.length ? (term.length / employees.length) * 100 : 0;

  const headcountByDept = departments.map((d, i) => ({ name: d.name, value: scoped.filter((e) => e.departmentId === d.id).length, color: CHART_COLORS[i % CHART_COLORS.length] })).filter((x) => x.value > 0);
  const genderData = ['Male', 'Female', 'Other'].map((g, i) => ({ name: g, value: scoped.filter((e) => e.gender === g).length, color: [CHART_COLORS[0], CHART_COLORS[4], CHART_COLORS[5]][i] })).filter((x) => x.value > 0);
  const typeData = ['Full-time', 'Part-time', 'Contract', 'Intern'].map((t) => ({ name: t, value: scoped.filter((e) => e.employmentType === t).length })).filter((x) => x.value > 0);

  // Attendance trend (last 14 days)
  const trend = useMemo(() => {
    const ids = new Set(scoped.map((e) => e.id));
    const rows = attendance.filter((a) => ids.has(a.employeeId) && a.date >= addDays(todayISO(), -13) && a.date <= todayISO());
    const byDate = new Map<string, { present: number; remote: number; absent: number; leave: number }>();
    rows.forEach((a) => { const r = byDate.get(a.date) || { present: 0, remote: 0, absent: 0, leave: 0 }; if (a.status === 'Present' || a.status === 'Regularized' || a.status === 'Half Day') r.present++; else if (a.status === 'Remote') r.remote++; else if (a.status === 'Absent') r.absent++; else if (a.status === 'On Leave') r.leave++; byDate.set(a.date, r); });
    return Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([date, r]) => ({ date: fmtDate(date).slice(0, 6), Present: r.present, Remote: r.remote, Absent: r.absent, 'On Leave': r.leave }));
  }, [attendance, scoped]);

  // Hiring funnel
  const stages = useAppStore.getState().recruitmentStages;
  const pipeline = candidates.filter((c) => { const req = requisitions.find((r) => r.id === c.requisitionId); return deptFilter === 'all' || req?.departmentId === deptFilter; });
  const funnel = stages.map((stage, i) => ({ name: stage, count: pipeline.filter((c) => c.stage === stage).length, color: CHART_COLORS[i % CHART_COLORS.length] }));
  const hires = pipeline.filter((c) => c.stage === 'Hired').length;
  const offerAccepted = useAppStore.getState().offers.filter((o) => o.status === 'Accepted' || o.status === 'Sent').length;
  const openReqs = requisitions.filter((r) => ['Approved', 'Open'].includes(r.status) && (deptFilter === 'all' || r.departmentId === deptFilter)).length;
  const sourceData = Array.from(new Set(pipeline.map((c) => c.source))).map((src) => ({ name: src, value: pipeline.filter((c) => c.source === src).length })).sort((a, b) => b.value - a.value);

  // Payroll cost trend
  const payrollTrend = runs.slice().sort((a, b) => a.month.localeCompare(b.month)).map((r) => ({ month: r.month, Gross: Math.round(r.totalGross / 100000), 'Employer cost': Math.round(r.totalEmployerCost / 100000), Net: Math.round(r.totalNet / 100000) }));
  const latestRun = runs.slice().sort((a, b) => b.month.localeCompare(a.month))[0];
  const avgCtc = scoped.length ? scoped.reduce((a, e) => a + e.ctcAnnual, 0) / scoped.length : 0;

  // Explainable attrition risk (rule-based demo scoring)
  const risk = useMemo(() => {
    const cutoff = addDays(todayISO(), -30);
    return scoped.filter((e) => e.status !== 'Notice Period').map((e) => {
      const reasons: string[] = [];
      let score = 0;
      const recs = attendance.filter((a) => a.employeeId === e.id && a.date >= cutoff);
      const absences = recs.filter((a) => a.status === 'Absent').length;
      const lates = recs.filter((a) => a.flags.includes('Late')).length;
      if (recs.length && absences >= 2) { score += 25; reasons.push(`${absences} unplanned absences in 30 days`); }
      if (lates >= 3) { score += 15; reasons.push(`${lates} late arrivals in 30 days`); }
      const tenure = tenureYears(e.joinDate);
      if (tenure < 1.2) { score += 15; reasons.push(`Early tenure (${tenure.toFixed(1)} yrs) — early-career flight risk`); }
      if (tenure > 3 && tenure < 5) { score += 10; reasons.push('Tenure band 3–5 years — external market pressure'); }
      const myReviews = reviews.filter((r) => r.employeeId === e.id && r.type !== 'Self');
      const lowRating = myReviews.find((r) => (r.calibratedRating || r.overall) > 0 && (r.calibratedRating || r.overall) < 3);
      if (lowRating) { score += 20; reasons.push(`Low performance rating (${(lowRating.calibratedRating || lowRating.overall).toFixed(1)}/5)`); }
      const completed = enrollments.filter((x) => x.employeeId === e.id && x.status === 'Completed').length;
      if (!completed) { score += 10; reasons.push('No completed learning in current cycle'); }
      if (e.workMode === 'Remote') { score += 5; reasons.push('Fully remote — lower connection to team'); }
      return { e, score: Math.min(95, score), reasons };
    }).filter((x) => x.score >= 30).sort((a, b) => b.score - a.score).slice(0, 8);
  }, [scoped, attendance, reviews, enrollments]);

  const exportTabs = (fmt: 'csv' | 'xlsx' | 'pdf') => {
    const headers = ['Department', 'Headcount', 'Active', 'On leave', 'Avg CTC (INR)', 'Avg tenure (yrs)', 'Attrition %'];
    const rows = departments.map((d) => { const emps = employees.filter((e) => e.departmentId === d.id); const act = emps.filter((e) => e.status !== 'Terminated'); const termD = emps.filter((e) => e.status === 'Terminated').length; return [d.name, emps.length, act.length, act.filter((e) => e.status === 'On Leave').length, act.length ? Math.round(act.reduce((a, e) => a + e.ctcAnnual, 0) / act.length) : 0, act.length ? Number((act.reduce((a, e) => a + tenureYears(e.joinDate), 0) / act.length).toFixed(1)) : 0, emps.length ? Number(((termD / emps.length) * 100).toFixed(1)) : 0]; });
    const name = `workforce_analytics_${todayISO()}`;
    if (fmt === 'csv') exportCSV(name, headers, rows);
    else if (fmt === 'xlsx') exportXLSX(name, [{ name: 'Workforce', headers, rows }]);
    else exportTablePDF({ filename: `${name}.pdf`, title: 'Workforce Analytics Report', subtitle: `As of ${fmtDate(todayISO())} · ${employees.length} employees`, headers, rows, company: settings.companyName });
    toast(`Analytics exported as ${fmt.toUpperCase()}.`, 'success');
  };

  return (
    <div>
      <PageHeader eyebrow="Insights" title="People analytics" subtitle="Workforce, attendance, hiring and payroll cost dashboards with explainable risk signals. All insights are computed live from your demo data."
        actions={<><Button variant="secondary" icon={Download} onClick={() => exportTabs('csv')}>CSV</Button><Button variant="secondary" icon={FileSpreadsheet} onClick={() => exportTabs('xlsx')}>XLSX</Button><Button variant="secondary" icon={FileText} onClick={() => exportTabs('pdf')}>PDF</Button></>} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Headcount" value={scoped.length} icon={Users} hint={`${employees.length - active.length} exits · ${active.filter((e) => e.status === 'Notice Period').length} in notice`} tone="brand" />
        <StatCard label="Attrition rate" value={`${attrition.toFixed(1)}%`} icon={TrendingUp} hint="Exited / total employees" tone={attrition > 15 ? 'danger' : 'success'} />
        <StatCard label="Average CTC" value={inr(Math.round(avgCtc))} icon={BadgeIndianRupee} hint={`Latest payroll net ${latestRun ? inr(latestRun.totalNet) : '—'}`} tone="purple" />
        <StatCard label="Open requisitions" value={openReqs} icon={Activity} hint={`${pipeline.length} candidates in pipeline`} tone="info" />
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-3"><Select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="h-10 w-auto min-w-[180px] py-0 text-xs"><option value="all">All departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select><span className="text-[11px] text-ink-500">Filters apply to headcount, attendance, hiring and risk views.</span></div>

      <Tabs className="mb-5" active={tab} onChange={setTab} tabs={[{ id: 'overview', label: 'Overview' }, { id: 'workforce', label: 'Workforce' }, { id: 'hiring', label: 'Hiring' }, { id: 'payroll', label: 'Payroll & cost' }]} />

      {tab === 'overview' && (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card className="p-5"><h3 className="mb-1 text-sm font-bold text-ink-900">Headcount by department</h3><p className="mb-2 text-[11px] text-ink-500">Active employees in scope</p><DonutChart data={headcountByDept} centerValue={String(scoped.length)} centerLabel="people" /></Card>
          <Card className="p-5"><h3 className="mb-1 text-sm font-bold text-ink-900">Attendance trend · last 14 days</h3><p className="mb-2 text-[11px] text-ink-500">Daily attendance records by status</p><TrendChart data={trend} xKey="date" series={[{ key: 'Present', color: '#10b981', name: 'Present' }, { key: 'Remote', color: '#0ea5e9', name: 'Remote' }, { key: 'On Leave', color: '#f59e0b', name: 'On Leave' }, { key: 'Absent', color: '#ef4444', name: 'Absent' }]} /></Card>
          <Card className="p-5"><h3 className="mb-1 text-sm font-bold text-ink-900">Diversity — gender</h3><p className="mb-2 text-[11px] text-ink-500">Workforce gender balance (active)</p><DonutChart data={genderData} centerValue={`${scoped.length ? Math.round(((scoped.filter((e) => e.gender === 'Female').length) / scoped.length) * 100) : 0}%`} centerLabel="women" /></Card>
          <Card className="p-5"><h3 className="mb-1 text-sm font-bold text-ink-900">Hiring funnel</h3><p className="mb-3 text-[11px] text-ink-500">Candidates by stage across all requisitions</p><FunnelBars data={funnel.map((f) => ({ label: f.name, value: f.count, color: f.color }))} /></Card>
        </div>
      )}

      {tab === 'workforce' && (
        <div className="space-y-5">
          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="p-5"><h3 className="mb-1 text-sm font-bold text-ink-900">Headcount by employment type</h3><p className="mb-3 text-[11px] text-ink-500">Full-time, part-time, contract and interns</p><BarChart data={typeData} xKey="name" series={[{ key: 'value', color: '#4f46e5', name: 'Employees' }]} /></Card>
            <Card className="p-5"><h3 className="mb-1 text-sm font-bold text-ink-900">Average tenure by department</h3><p className="mb-3 text-[11px] text-ink-500">Years (active employees)</p><BarChart horizontal data={departments.map((d) => { const emps = active.filter((e) => e.departmentId === d.id); return { name: d.name.length > 16 ? d.name.slice(0, 15) + '…' : d.name, Years: emps.length ? Number((emps.reduce((a, e) => a + tenureYears(e.joinDate), 0) / emps.length).toFixed(1)) : 0 }; })} xKey="name" series={[{ key: 'Years', color: '#0ea5e9', name: 'Avg tenure (yrs)' }]} /></Card>
          </div>
          <Card className="overflow-hidden">
            <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Department scorecard</h3><p className="text-[11px] text-ink-500">Headcount, leave load, average CTC, tenure and attrition by department.</p></div>
            <div className="overflow-x-auto"><table className="table-base min-w-[820px]"><thead><tr><th>Department</th><th>Headcount</th><th>Active</th><th>On leave</th><th>Avg CTC</th><th>Avg tenure</th><th>Attrition</th></tr></thead><tbody>
              {departments.map((d) => { const emps = employees.filter((e) => e.departmentId === d.id); const act = emps.filter((e) => e.status !== 'Terminated'); const termD = emps.filter((e) => e.status === 'Terminated').length; return (
                <tr key={d.id}><td><div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} /><span className="text-xs font-semibold text-ink-800">{d.name}</span></div></td><td className="text-xs">{emps.length}</td><td className="text-xs">{act.length}</td><td className="text-xs">{act.filter((e) => e.status === 'On Leave').length}</td><td className="text-xs">{inr(act.length ? Math.round(act.reduce((a, e) => a + e.ctcAnnual, 0) / act.length) : 0)}</td><td className="text-xs">{act.length ? (act.reduce((a, e) => a + tenureYears(e.joinDate), 0) / act.length).toFixed(1) : '0'} yrs</td><td><Badge tone={emps.length && termD / emps.length > 0.2 ? 'danger' : 'success'}>{emps.length ? ((termD / emps.length) * 100).toFixed(1) : '0'}%</Badge></td></tr>
              ); })}
            </tbody></table></div>
          </Card>
        </div>
      )}

      {tab === 'hiring' && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Candidates in pipeline" value={pipeline.length} icon={Users} hint={`${hires} hired`} tone="brand" />
            <StatCard label="Open roles" value={openReqs} icon={Activity} hint="Approved + open requisitions" tone="info" />
            <StatCard label="Offers active" value={offerAccepted} icon={TrendingUp} hint="Sent or accepted" tone="purple" />
            <StatCard label="Offer acceptance" value={pipeline.length ? `${Math.round((hires / Math.max(1, pipeline.filter((c) => ['Offer', 'Hired'].includes(c.stage)).length)) * 100)}%` : '—'} icon={TrendingUp} hint="Hired / reached offer stage" tone="success" />
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="p-5"><h3 className="mb-1 text-sm font-bold text-ink-900">Funnel by stage</h3><p className="mb-3 text-[11px] text-ink-500">Candidate conversion through the hiring stages</p><FunnelBars data={funnel.map((f) => ({ label: f.name, value: f.count, color: f.color }))} /></Card>
            <Card className="p-5"><h3 className="mb-1 text-sm font-bold text-ink-900">Candidates by source</h3><p className="mb-3 text-[11px] text-ink-500">Where applicants come from</p><BarChart horizontal data={sourceData.map((s) => ({ name: s.name, Candidates: s.value }))} xKey="name" series={[{ key: 'Candidates', color: '#8b5cf6', name: 'Candidates' }]} /></Card>
          </div>
          <Card className="overflow-hidden">
            <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Requisition health</h3><p className="text-[11px] text-ink-500">Days open and candidate count per role.</p></div>
            <div className="overflow-x-auto"><table className="table-base min-w-[760px]"><thead><tr><th>Requisition</th><th>Department</th><th>Openings</th><th>Stage</th><th>Candidates</th><th>Priority</th></tr></thead><tbody>
              {requisitions.filter((r) => deptFilter === 'all' || r.departmentId === deptFilter).map((r) => <tr key={r.id}><td><p className="text-xs font-semibold text-ink-800">{r.title}</p><p className="text-[11px] text-ink-500">{r.id} · target {fmtDate(r.targetDate)}</p></td><td className="text-xs">{departments.find((d) => d.id === r.departmentId)?.name}</td><td className="text-xs">{r.openings}</td><td><Badge tone={r.status === 'Open' ? 'success' : r.status === 'Closed' ? 'neutral' : r.status === 'On Hold' ? 'warning' : 'info'}>{r.status}</Badge></td><td className="text-xs">{candidates.filter((c) => c.requisitionId === r.id).length}</td><td><Badge tone={r.priority === 'Urgent' ? 'danger' : r.priority === 'High' ? 'warning' : 'neutral'}>{r.priority}</Badge></td></tr>)}
            </tbody></table></div>
          </Card>
        </div>
      )}

      {tab === 'payroll' && (
        <div className="space-y-5">
          <div className="grid gap-5 xl:grid-cols-3">
            <Card className="p-5 xl:col-span-2"><h3 className="mb-1 text-sm font-bold text-ink-900">Payroll cost trend (₹ lakh)</h3><p className="mb-3 text-[11px] text-ink-500">Gross, net and total employer cost per payroll run</p><TrendChart data={payrollTrend} xKey="month" series={[{ key: 'Employer cost', color: '#4f46e5', name: 'Employer cost' }, { key: 'Gross', color: '#0ea5e9', name: 'Gross' }, { key: 'Net', color: '#10b981', name: 'Net pay' }]} /></Card>
            <Card className="p-5"><h3 className="mb-1 text-sm font-bold text-ink-900">Employer cost split</h3><p className="mb-2 text-[11px] text-ink-500">{latestRun ? latestRun.periodLabel : 'No run'} · total {latestRun ? inr(latestRun.totalEmployerCost) : '—'}</p>{latestRun ? <DonutChart data={[{ name: 'Net pay to employees', value: latestRun.totalNet, color: '#4f46e5' }, { name: 'Statutory & deductions', value: latestRun.totalDeductions, color: '#0ea5e9' }, { name: 'Employer contributions', value: Math.max(0, latestRun.totalEmployerCost - latestRun.totalGross), color: '#10b981' }]} centerValue={latestRun.employeeCount.toString()} centerLabel="payslips" /> : <p className="text-xs text-ink-500">No payroll data.</p>}</Card>
          </div>
          <Card className="overflow-hidden">
            <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Run history</h3></div>
            <div className="overflow-x-auto"><table className="table-base min-w-[720px]"><thead><tr><th>Period</th><th>Status</th><th>Employees</th><th>Gross</th><th>Deductions</th><th>Net</th><th>Employer cost</th></tr></thead><tbody>
              {runs.slice().sort((a, b) => b.month.localeCompare(a.month)).map((r) => <tr key={r.id}><td className="text-xs font-semibold text-ink-800">{r.periodLabel}</td><td><Badge tone={r.status === 'Locked' ? 'success' : r.status === 'Approved' ? 'info' : r.status === 'Pending Approval' ? 'warning' : 'neutral'}>{r.status}</Badge></td><td className="text-xs">{r.employeeCount}</td><td className="text-xs">{inr(r.totalGross)}</td><td className="text-xs">{inr(r.totalDeductions)}</td><td className="text-xs font-semibold">{inr(r.totalNet)}</td><td className="text-xs">{inr(r.totalEmployerCost)}</td></tr>)}
            </tbody></table></div>
          </Card>
        </div>
      )}

      <Card className="mt-5 overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-ink-100 p-4 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="flex items-center gap-2 text-sm font-bold text-ink-900"><AlertTriangle className="h-4 w-4 text-amber-500" /> Attrition-risk watchlist · explainable signals</h3><p className="text-[11px] text-ink-500">Rule-based demo model. Each score shows exactly which factors contributed so managers can have a supportive conversation — never use this as the sole basis for any employment decision.</p></div><Badge tone="warning">{risk.length} people need attention</Badge></div>
        {!risk.length ? <p className="p-5 text-xs text-ink-500">No elevated risk signals in this scope right now.</p> : (
          <div className="overflow-x-auto"><table className="table-base min-w-[820px]"><thead><tr><th>Employee</th><th>Department</th><th>Risk score</th><th>Contributing factors</th><th className="text-right">Action</th></tr></thead><tbody>
            {risk.map(({ e, score, reasons }) => (
              <tr key={e.id}><td><div className="flex items-center gap-2"><Avatar employee={e} size="xs" /><div><p className="text-xs font-semibold text-ink-800">{fullName(e)}</p><p className="text-[10px] text-ink-500">{e.designation} · {tenureYears(e.joinDate).toFixed(1)} yrs</p></div></div></td><td className="text-xs text-ink-600">{departments.find((d) => d.id === e.departmentId)?.name}</td><td><div className="flex items-center gap-2"><div className="h-1.5 w-16 rounded-full bg-ink-100"><div className="h-full rounded-full" style={{ width: `${score}%`, background: score >= 60 ? '#ef4444' : score >= 45 ? '#f59e0b' : '#0ea5e9' }} /></div><span className="text-xs font-bold text-ink-800">{score}</span></div></td><td><div className="flex max-w-[360px] flex-wrap gap-1">{reasons.slice(0, 3).map((r) => <span key={r} className="rounded-md bg-ink-50 px-1.5 py-0.5 text-[10px] text-ink-600">{r}</span>)}</div></td><td className="text-right"><Button size="xs" variant="secondary" onClick={() => (window.location.hash = `#/employees?focus=${e.id}`)}>View profile</Button></td></tr>
            ))}
          </tbody></table></div>
        )}
      </Card>
    </div>
  );
}
