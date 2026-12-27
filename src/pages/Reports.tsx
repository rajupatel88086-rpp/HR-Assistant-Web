import { useMemo, useState } from 'react';
import { CalendarClock, Download, FileSpreadsheet, FileText, Play, Plus, Save, TableProperties, Trash2, Webhook } from 'lucide-react';
import { useAppStore } from '../store';
import { Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, SearchInput, Select, StatCard, Tabs, Toggle, toast } from '../components/ui';
import { exportCSV, exportTablePDF, exportXLSX } from '../lib/exports';
import { cn, fmtDate, fullName, inr, todayISO } from '../lib/utils';

type Row = Record<string, string | number>;
interface Col { key: string; label: string }
interface SourceDef { id: string; label: string; description: string; columns: Col[]; rows: Row[]; dateKey?: string }

interface SavedReport { id: string; name: string; source: string; cols: string[]; dept: string; status: string; groupBy: string; from: string; to: string; schedule?: string }

const STORAGE_KEY = 'novahr-saved-reports-v1';

export default function Reports() {
  const employees = useAppStore((s) => s.employees);
  const departments = useAppStore((s) => s.departments);
  const locations = useAppStore((s) => s.locations);
  const attendance = useAppStore((s) => s.attendance);
  const leaveRequests = useAppStore((s) => s.leaveRequests);
  const leaveTypes = useAppStore((s) => s.leaveTypes);
  const payrollRuns = useAppStore((s) => s.payrollRuns);
  const claims = useAppStore((s) => s.expenseClaims);
  const candidates = useAppStore((s) => s.candidates);
  const requisitions = useAppStore((s) => s.requisitions);
  const webhooks = useAppStore((s) => s.apiWebhooks);
  const settings = useAppStore((s) => s.settings);

  const sources: SourceDef[] = useMemo(() => {
    const deptName = (id: string) => departments.find((d) => d.id === id)?.name || '';
    const locName = (id: string) => locations.find((l) => l.id === id)?.name || '';
    const empOf = (id: string) => employees.find((e) => e.id === id);
    const latestRuns = payrollRuns.slice().sort((a, b) => b.month.localeCompare(a.month)).slice(0, 1);
    return [
      { id: 'employees', label: 'Employees', description: 'Master employee data: job, status, location and compensation.', dateKey: 'joinDate', columns: [{ key: 'id', label: 'Employee ID' }, { key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'department', label: 'Department' }, { key: 'designation', label: 'Designation' }, { key: 'location', label: 'Location' }, { key: 'status', label: 'Status' }, { key: 'employmentType', label: 'Type' }, { key: 'joinDate', label: 'Join Date' }, { key: 'ctcAnnual', label: 'Annual CTC' }], rows: employees.map((e) => ({ id: e.id, name: fullName(e), email: e.email, department: deptName(e.departmentId), designation: e.designation, location: locName(e.locationId), status: e.status, employmentType: e.employmentType, joinDate: e.joinDate, ctcAnnual: e.ctcAnnual })) },
      { id: 'attendance', label: 'Attendance', description: 'Daily attendance records with hours, overtime and exception flags.', dateKey: 'date', columns: [{ key: 'date', label: 'Date' }, { key: 'employee', label: 'Employee' }, { key: 'department', label: 'Department' }, { key: 'status', label: 'Status' }, { key: 'punchIn', label: 'Punch In' }, { key: 'punchOut', label: 'Punch Out' }, { key: 'workHours', label: 'Hours' }, { key: 'overtimeMins', label: 'OT (min)' }, { key: 'flags', label: 'Flags' }], rows: attendance.map((a) => { const e = empOf(a.employeeId); return { date: a.date, employee: e ? fullName(e) : a.employeeId, department: e ? deptName(e.departmentId) : '', status: a.status, punchIn: a.punchIn || '—', punchOut: a.punchOut || '—', workHours: a.workHours, overtimeMins: a.overtimeMins, flags: a.flags.join(', ') || '—' }; }) },
      { id: 'leave', label: 'Leave Requests', description: 'All leave applications with type, dates, duration and approval status.', dateKey: 'startDate', columns: [{ key: 'id', label: 'Request ID' }, { key: 'employee', label: 'Employee' }, { key: 'department', label: 'Department' }, { key: 'leaveType', label: 'Leave Type' }, { key: 'startDate', label: 'From' }, { key: 'endDate', label: 'To' }, { key: 'durationDays', label: 'Days' }, { key: 'status', label: 'Status' }], rows: leaveRequests.map((l) => { const e = empOf(l.employeeId); return { id: l.id, employee: e ? fullName(e) : l.employeeId, department: e ? deptName(e.departmentId) : '', leaveType: leaveTypes.find((t) => t.id === l.leaveTypeId)?.name || l.leaveTypeId, startDate: l.startDate, endDate: l.endDate, durationDays: l.durationDays, status: l.status }; }) },
      { id: 'payroll', label: 'Payroll (latest run)', description: 'Payslip-level earnings, deductions and net pay from the latest payroll run.', columns: [{ key: 'employeeId', label: 'Employee ID' }, { key: 'name', label: 'Name' }, { key: 'department', label: 'Department' }, { key: 'status', label: 'Run Status' }, { key: 'daysPayable', label: 'Days Payable' }, { key: 'lopDays', label: 'LOP Days' }, { key: 'grossEarnings', label: 'Gross' }, { key: 'totalDeductions', label: 'Deductions' }, { key: 'netPay', label: 'Net Pay' }], rows: latestRuns.flatMap((r) => r.payslips.map((p) => { const e = empOf(p.employeeId); return { employeeId: p.employeeId, name: e ? fullName(e) : p.employeeId, department: e ? deptName(e.departmentId) : '', status: r.status, daysPayable: p.daysPayable, lopDays: p.lopDays, grossEarnings: p.grossEarnings, totalDeductions: p.totalDeductions, netPay: p.netPay }; })) },
      { id: 'expenses', label: 'Expense Claims', description: 'Reimbursement claims with category, amount, policy exception flag and status.', dateKey: 'date', columns: [{ key: 'id', label: 'Claim ID' }, { key: 'employee', label: 'Employee' }, { key: 'department', label: 'Department' }, { key: 'category', label: 'Category' }, { key: 'title', label: 'Title' }, { key: 'date', label: 'Date' }, { key: 'amount', label: 'Amount' }, { key: 'status', label: 'Status' }, { key: 'policyException', label: 'Policy Exception' }], rows: claims.map((c) => { const e = empOf(c.employeeId); return { id: c.id, employee: e ? fullName(e) : c.employeeId, department: e ? deptName(e.departmentId) : '', category: c.category, title: c.title, date: c.date, amount: c.amount, status: c.status, policyException: c.policyException ? 'Yes' : 'No' }; }) },
      { id: 'candidates', label: 'Recruitment Pipeline', description: 'Candidates, stage, source, experience and expected CTC.', columns: [{ key: 'id', label: 'Candidate ID' }, { key: 'name', label: 'Name' }, { key: 'role', label: 'Requisition' }, { key: 'department', label: 'Department' }, { key: 'stage', label: 'Stage' }, { key: 'source', label: 'Source' }, { key: 'experienceYears', label: 'Experience (yrs)' }, { key: 'expectedCtc', label: 'Expected CTC' }], rows: candidates.map((c) => { const req = requisitions.find((r) => r.id === c.requisitionId); return { id: c.id, name: c.name, role: req?.title || c.requisitionId, department: req ? deptName(req.departmentId) : '', stage: c.stage, source: c.source, experienceYears: c.experienceYears, expectedCtc: c.expectedCtc }; }) },
    ];
  }, [employees, departments, locations, attendance, leaveRequests, leaveTypes, payrollRuns, claims, candidates, requisitions]);

  const [tab, setTab] = useState('builder');
  const [sourceId, setSourceId] = useState('employees');
  const [cols, setCols] = useState<string[]>(['id', 'name', 'department', 'designation', 'location', 'status', 'joinDate', 'ctcAnnual']);
  const [dept, setDept] = useState('all');
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [groupBy, setGroupBy] = useState('none');
  const [ran, setRan] = useState(false);
  const [search, setSearch] = useState('');
  const [saved, setSaved] = useState<SavedReport[]>(() => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; } });
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [scheduleFor, setScheduleFor] = useState<SavedReport | null>(null);
  const [scheduleFreq, setScheduleFreq] = useState('Weekly — Monday 8:00 AM');
  const [scheduleEmail, setScheduleEmail] = useState('hr@novaorbit.in');

  const source = sources.find((s) => s.id === sourceId)!;
  const selectedCols = source.columns.filter((c) => cols.includes(c.key));
  const statuses = useMemo(() => Array.from(new Set(source.rows.map((r) => String(r.status ?? '')).filter(Boolean))), [source]);

  const switchSource = (id: string) => {
    const s = sources.find((x) => x.id === id)!;
    setSourceId(id); setCols(s.columns.map((c) => c.key)); setDept('all'); setStatus('all'); setGroupBy('none'); setFrom(''); setTo(''); setRan(false); setSearch('');
  };

  const filteredRows = useMemo(() => {
    return source.rows.filter((r) => {
      if (dept !== 'all' && String(r.department || '') !== dept) return false;
      if (status !== 'all' && String(r.status || '') !== status) return false;
      if (source.dateKey && from && String(r[source.dateKey] || '') < from) return false;
      if (source.dateKey && to && String(r[source.dateKey] || '') > to) return false;
      if (search.trim() && !selectedCols.some((c) => String(r[c.key] ?? '').toLowerCase().includes(search.trim().toLowerCase()))) return false;
      return true;
    });
  }, [source, dept, status, from, to, search, selectedCols]);

  const grouped = useMemo(() => {
    if (groupBy === 'none') return [];
    const numericCols = selectedCols.filter((c) => filteredRows.some((r) => typeof r[c.key] === 'number'));
    const map = new Map<string, { key: string; count: number; sums: Record<string, number> }>();
    filteredRows.forEach((r) => { const k = String(r[groupBy] ?? '—'); const g = map.get(k) || { key: k, count: 0, sums: {} }; g.count++; numericCols.forEach((c) => { g.sums[c.key] = (g.sums[c.key] || 0) + Number(r[c.key] || 0); }); map.set(k, g); });
    return [{ cols: numericCols, rows: Array.from(map.values()).sort((a, b) => b.count - a.count) }];
  }, [groupBy, filteredRows, selectedCols]);

  const datasetForExport = () => search.trim() ? filteredRows : filteredRows;
  const exportReport = (fmt: 'csv' | 'xlsx' | 'pdf') => {
    const headers = selectedCols.map((c) => c.label);
    const rows = datasetForExport().map((r) => selectedCols.map((c) => r[c.key]));
    const name = `${sourceId}_report_${todayISO()}`;
    if (fmt === 'csv') exportCSV(name, headers, rows);
    else if (fmt === 'xlsx') exportXLSX(name, [{ name: source.label.slice(0, 31), headers, rows }]);
    else exportTablePDF({ filename: `${name}.pdf`, title: `${source.label} Report`, subtitle: `Generated ${fmtDate(todayISO())} · ${rows.length} rows${dept !== 'all' ? ` · ${dept}` : ''}${from || to ? ` · ${from || 'start'} to ${to || 'today'}` : ''}`, headers, rows, company: settings.companyName });
    toast(`Report exported as ${fmt.toUpperCase()} (${rows.length} rows).`, 'success');
  };

  const persistSaved = (next: SavedReport[]) => { setSaved(next); try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore quota */ } };

  const saveReport = () => {
    if (!saveName.trim()) { toast('Enter a report name.', 'error'); return; }
    const rep: SavedReport = { id: `RPT-${Date.now().toString(36).toUpperCase()}`, name: saveName.trim(), source: sourceId, cols: [...cols], dept, status, groupBy, from, to };
    persistSaved([rep, ...saved]);
    toast(`Report "${rep.name}" saved.`, 'success'); setSaveOpen(false); setSaveName('');
  };

  const loadReport = (r: SavedReport) => {
    const s = sources.find((x) => x.id === r.source); if (!s) { toast('This report uses a data source that no longer exists.', 'error'); return; }
    setSourceId(r.source); setCols(r.cols.length ? r.cols : s.columns.map((c) => c.key)); setDept(r.dept); setStatus(r.status); setGroupBy(r.groupBy); setFrom(r.from); setTo(r.to); setRan(true); setSearch(''); setTab('builder');
  };

  const applySchedule = () => { if (!scheduleFor) return; const next = saved.map((r) => r.id === scheduleFor.id ? { ...r, schedule: `${scheduleFreq} → ${scheduleEmail}` } : r); persistSaved(next); toast(`Schedule saved: ${scheduleFreq} to ${scheduleEmail} (simulated — no real email is sent).`, 'success'); setScheduleFor(null); };

  return (
    <div>
      <PageHeader eyebrow="Insights" title="Report builder" subtitle="Build custom reports from any people dataset, filter and group the results, then export to CSV, XLSX or PDF. Save configurations and simulate scheduled delivery."
        actions={<Button icon={Save} onClick={() => { setSaveName(''); setSaveOpen(true); }} disabled={!selectedCols.length}>Save report</Button>} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Data sources" value={sources.length} icon={TableProperties} hint="Employees, attendance, leave, payroll, expenses, hiring" tone="brand" />
        <StatCard label="Rows in current source" value={filteredRows.length} icon={TableProperties} hint={`${source.rows.length} total before filters`} tone="info" />
        <StatCard label="Saved reports" value={saved.length} icon={Save} hint="Stored in this browser" tone="purple" />
        <StatCard label="Scheduled deliveries" value={saved.filter((r) => r.schedule).length} icon={CalendarClock} hint="Simulated email schedules" tone="success" />
      </div>

      <Tabs className="mb-5" active={tab} onChange={setTab} tabs={[{ id: 'builder', label: 'Report builder' }, { id: 'saved', label: `Saved reports (${saved.length})` }, { id: 'api', label: 'API & webhooks' }]} />

      {tab === 'builder' && (
        <div className="space-y-5">
          <Card className="p-5">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <Field label="Data source" hint={source.description} className="xl:col-span-2"><Select value={sourceId} onChange={(e) => switchSource(e.target.value)}>{sources.map((s) => <option key={s.id} value={s.id}>{s.label} ({s.rows.length} rows)</option>)}</Select></Field>
              <Field label="Department filter"><Select value={dept} onChange={(e) => setDept(e.target.value)}><option value="all">All departments</option>{departments.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}</Select></Field>
              <Field label="Status filter"><Select value={status} onChange={(e) => setStatus(e.target.value)}><option value="all">All statuses</option>{statuses.map((s) => <option key={s} value={s}>{s}</option>)}</Select></Field>
              {source.dateKey && <Field label={`From (${source.dateKey})`}><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>}
              {source.dateKey && <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>}
              <Field label="Group summary by"><Select value={groupBy} onChange={(e) => setGroupBy(e.target.value)}><option value="none">No grouping</option>{selectedCols.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select></Field>
              <div className="flex items-end"><Button className="w-full" icon={Play} onClick={() => { setRan(true); toast(`Report ran: ${filteredRows.length} rows match your filters.`, 'info'); }}>Run report</Button></div>
            </div>
            <div className="mt-4 border-t border-ink-100 pt-4">
              <p className="mb-2 text-xs font-bold text-ink-700">Columns to include <span className="font-normal text-ink-400">({selectedCols.length} of {source.columns.length})</span></p>
              <div className="flex flex-wrap gap-2">
                {source.columns.map((c) => { const on = cols.includes(c.key); return <button key={c.key} onClick={() => setCols((prev) => on ? prev.filter((k) => k !== c.key) : [...prev, c.key])} className={cn('rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition', on ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-ink-200 bg-white text-ink-500 hover:border-ink-300')}>{on ? '✓ ' : '+ '}{c.label}</button>; })}
              </div>
            </div>
          </Card>

          {ran && (
            <>
              {groupBy !== 'none' && grouped[0] && (
                <Card className="overflow-hidden">
                  <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Group summary by {selectedCols.find((c) => c.key === groupBy)?.label}</h3><p className="text-[11px] text-ink-500">Count of rows and sums of numeric columns in the filtered result.</p></div>
                  <div className="overflow-x-auto"><table className="table-base"><thead><tr><th>{selectedCols.find((c) => c.key === groupBy)?.label}</th><th>Rows</th>{grouped[0].cols.map((c) => <th key={c.key}>Sum of {c.label}</th>)}</tr></thead><tbody>
                    {grouped[0].rows.map((g) => <tr key={g.key}><td className="text-xs font-semibold text-ink-800">{g.key}</td><td className="text-xs">{g.count}</td>{grouped[0].cols.map((c) => <td key={c.key} className="text-xs">{c.key.toLowerCase().includes('ctc') || c.key.toLowerCase().includes('amount') || c.key.toLowerCase().includes('pay') || c.key.toLowerCase().includes('earn') || c.key.toLowerCase().includes('deduct') || c.key.toLowerCase().includes('cost') ? inr(g.sums[c.key]) : Math.round(g.sums[c.key] * 10) / 10}</td>)}</tr>)}
                  </tbody></table></div>
                </Card>
              )}
              <Card className="overflow-hidden">
                <div className="flex flex-col gap-3 border-b border-ink-100 p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div><h3 className="text-sm font-bold text-ink-900">Report results <span className="font-normal text-ink-400">· {filteredRows.length} rows</span></h3><p className="text-[11px] text-ink-500">{source.label} · export downloads the filtered result with selected columns only.</p></div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SearchInput value={search} onChange={setSearch} placeholder="Search results..." className="w-48" />
                    <Button size="sm" variant="secondary" icon={Download} onClick={() => exportReport('csv')}>CSV</Button>
                    <Button size="sm" variant="secondary" icon={FileSpreadsheet} onClick={() => exportReport('xlsx')}>XLSX</Button>
                    <Button size="sm" variant="secondary" icon={FileText} onClick={() => exportReport('pdf')}>PDF</Button>
                  </div>
                </div>
                {!filteredRows.length ? <EmptyState icon={TableProperties} title="No rows match the current filters" description="Relax the department, status, date filters or search term and run again." /> : (
                  <div className="max-h-[520px] overflow-auto"><table className="table-base min-w-max"><thead className="sticky top-0 z-10 bg-white"><tr>{selectedCols.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead><tbody>
                    {filteredRows.slice(0, 250).map((r, i) => <tr key={i}>{selectedCols.map((c) => { const v = r[c.key]; const isMoney = ['ctcAnnual', 'grossEarnings', 'totalDeductions', 'netPay', 'amount', 'expectedCtc'].includes(c.key); return <td key={c.key} className={cn('whitespace-nowrap text-xs', c.key === selectedCols[0].key && 'font-semibold text-ink-800')}>{isMoney && typeof v === 'number' ? inr(v) : String(v ?? '—')}</td>; })}</tr>)}
                  </tbody></table></div>
                )}
                {filteredRows.length > 250 && <p className="border-t border-ink-100 px-4 py-2.5 text-[11px] text-ink-400">Showing first 250 rows in the preview. Exports include all {filteredRows.length} filtered rows.</p>}
              </Card>
            </>
          )}
          {!ran && <Card className="p-8 text-center"><span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><TableProperties className="h-6 w-6" /></span><h3 className="font-display text-base font-bold text-ink-900">Configure your report and click “Run report”</h3><p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-ink-500">Pick a data source, choose columns, apply filters and an optional group summary. Results update from live demo data and can be exported or saved for later.</p></Card>}
        </div>
      )}

      {tab === 'saved' && (
        !saved.length ? <EmptyState icon={Save} title="No saved reports yet" description="Build a report and click Save report to reuse it later. Saved reports are stored in this browser only." action={<Button size="sm" onClick={() => setTab('builder')}>Open report builder</Button>} /> : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {saved.map((r) => (
              <Card key={r.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-2"><Badge tone="brand">{sources.find((s) => s.id === r.source)?.label || r.source}</Badge>{r.schedule && <Badge tone="success"><CalendarClock className="h-3 w-3" /> Scheduled</Badge>}</div>
                <h3 className="mt-2 font-display text-base font-bold text-ink-900">{r.name}</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-500">{r.cols.length} columns · {r.dept === 'all' ? 'All departments' : r.dept}{r.status !== 'all' ? ` · ${r.status}` : ''}{r.groupBy !== 'none' ? ` · grouped by ${r.groupBy}` : ''}{r.from || r.to ? ` · ${r.from || 'start'} → ${r.to || 'today'}` : ''}</p>
                {r.schedule && <p className="mt-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700">{r.schedule}</p>}
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <Button size="sm" icon={Play} onClick={() => loadReport(r)}>Open & run</Button>
                  <Button size="sm" variant="secondary" icon={CalendarClock} onClick={() => { setScheduleFor(r); setScheduleFreq('Weekly — Monday 8:00 AM'); setScheduleEmail('hr@novaorbit.in'); }}>Schedule</Button>
                  <Button size="sm" variant="ghost" icon={Trash2} onClick={() => { persistSaved(saved.filter((x) => x.id !== r.id)); toast(`"${r.name}" deleted.`, 'info'); }}>Delete</Button>
                </div>
              </Card>
            ))}
          </div>
        )
      )}

      {tab === 'api' && (
        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Webhook className="h-5 w-5" /></span><div><h3 className="font-display text-base font-bold text-ink-900">REST API & webhooks</h3><p className="mt-1 text-xs leading-relaxed text-ink-600">Reports and events can be consumed by your own systems. In production every request uses a scoped bearer token and HMAC-signed webhooks. In this demo the endpoints are documented and webhooks are simulated configuration only.</p></div></div>
            <div className="mt-4 rounded-xl bg-ink-900 p-4 font-mono text-[11px] leading-relaxed text-slate-200"><p><span className="text-emerald-400">GET</span> /api/v1/reports/{sourceId}?department=Engineering&amp;status=Active&amp;from={from || 'YYYY-MM-DD'}&amp;to={to || 'YYYY-MM-DD'}</p><p className="text-slate-400">Authorization: Bearer &lt;API_TOKEN&gt;</p><p className="text-slate-400">Accept: application/json | text/csv | application/vnd.openxmlformats-officedocument.spreadsheetml.sheet</p><p className="mt-2"><span className="text-amber-300">POST</span> /api/v1/webhooks/test → delivers a sample event to every active webhook</p></div>
            <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="secondary" icon={Download} onClick={() => { exportCSV(`api_${sourceId}_sample`, selectedCols.map((c) => c.label), filteredRows.slice(0, 50).map((r) => selectedCols.map((c) => r[c.key]))); toast('Sample API payload exported as CSV.', 'success'); }}>Download sample payload</Button><Button size="sm" variant="secondary" onClick={() => setTab('builder')}>Back to builder</Button></div>
          </Card>
          <Card className="overflow-hidden">
            <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Configured webhooks</h3><p className="text-[11px] text-ink-500">Manage endpoints and signing secrets in Administration → API & webhooks (Super Admin only).</p></div>
            {!webhooks.length ? <EmptyState icon={Webhook} title="No webhooks configured" description="Add an endpoint in Administration to receive events such as employee.created or payroll.locked." /> : (
              <div className="divide-y divide-ink-100">{webhooks.map((w) => <div key={w.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="text-xs font-bold text-ink-800">{w.label} {w.active ? <Badge tone="success" className="ml-1">Active</Badge> : <Badge tone="neutral" className="ml-1">Paused</Badge>}</p><p className="truncate font-mono text-[11px] text-ink-500">{w.url}</p><p className="mt-1 text-[10px] text-ink-400">Events: {w.events.join(', ')}</p></div><span className="text-[11px] text-ink-400">{w.lastDeliveryAt ? `Last delivery ${fmtDate(w.lastDeliveryAt)}` : 'Never delivered'}</span></div>)}</div>
            )}
          </Card>
        </div>
      )}

      <Modal open={saveOpen} onClose={() => setSaveOpen(false)} title="Save report" description="Saved reports remember the source, columns, filters and grouping. They are stored in this browser for the demo." size="md" footer={<><Button variant="secondary" onClick={() => setSaveOpen(false)}>Cancel</Button><Button icon={Save} onClick={saveReport}>Save report</Button></>}>
        <Field label="Report name" required><Input value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="e.g. Active engineers by location" /></Field>
        <p className="mt-3 text-[11px] text-ink-500">{source.label} · {selectedCols.length} columns · {dept === 'all' ? 'All departments' : dept} · {status === 'all' ? 'All statuses' : status}{groupBy !== 'none' ? ` · grouped by ${groupBy}` : ''}</p>
      </Modal>

      <Modal open={!!scheduleFor} onClose={() => setScheduleFor(null)} title="Schedule report delivery" description={scheduleFor ? `"${scheduleFor.name}" — simulated scheduling. No real email is sent in this demo.` : ''} size="md" footer={<><Button variant="secondary" onClick={() => setScheduleFor(null)}>Cancel</Button><Button icon={CalendarClock} onClick={applySchedule}>Save schedule</Button></>}>
        <div className="grid gap-4">
          <Field label="Frequency"><Select value={scheduleFreq} onChange={(e) => setScheduleFreq(e.target.value)}>{['Daily — 8:00 AM', 'Weekly — Monday 8:00 AM', 'Fortnightly — Monday 8:00 AM', 'Monthly — 1st, 8:00 AM'].map((f) => <option key={f}>{f}</option>)}</Select></Field>
          <Field label="Send to" hint="Multiple addresses separated by commas."><Input value={scheduleEmail} onChange={(e) => setScheduleEmail(e.target.value)} placeholder="hr@novaorbit.in, cfo@novaorbit.in" /></Field>
          <Field label="Format"><Select defaultValue="XLSX"><option>XLSX</option><option>PDF</option><option>CSV</option></Select></Field>
        </div>
      </Modal>
    </div>
  );
}
