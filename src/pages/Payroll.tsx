import { useState } from 'react';
import { AlertTriangle, BadgeIndianRupee, CheckCircle2, Download, FileSpreadsheet, FileText, Landmark, Lock, Play, Plus, Send, Wallet } from 'lucide-react';
import { useAppStore } from '../store';
import type { PayrollRun } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, SearchInput, Select, StatCard, Tabs, Textarea, toast } from '../components/ui';
import { canApprovePayroll, ROLE_LABELS } from '../lib/permissions';
import { exportCSV, exportTablePDF, exportXLSX, payslipPDF } from '../lib/exports';
import { makeSalaryStructure } from '../lib/payroll';
import { cn, fmtDate, fullName, inr, todayISO } from '../lib/utils';

const STATUS_TONE: Record<string, 'neutral' | 'warning' | 'info' | 'success'> = { Draft: 'neutral', 'Pending Approval': 'warning', Approved: 'info', Locked: 'success' };

export default function Payroll() {
  const employees = useAppStore((s) => s.employees);
  const departments = useAppStore((s) => s.departments);
  const accounts = useAppStore((s) => s.accounts);
  const session = useAppStore((s) => s.session);
  const runs = useAppStore((s) => s.payrollRuns);
  const revisions = useAppStore((s) => s.salaryRevisions);
  const claims = useAppStore((s) => s.expenseClaims);
  const settings = useAppStore((s) => s.settings);
  const buildRun = useAppStore((s) => s.buildPayrollRun);
  const submitRun = useAppStore((s) => s.submitPayrollRun);
  const approveRun = useAppStore((s) => s.approvePayrollRun);
  const returnRun = useAppStore((s) => s.returnPayrollRun);
  const lockRun = useAppStore((s) => s.lockPayrollRun);
  const reviseSalary = useAppStore((s) => s.reviseSalary);

  const account = accounts.find((a) => a.id === session?.accountId);
  const role = account?.role || 'employee';
  const canApprove = canApprovePayroll(role);
  const canOperate = ['payroll_officer', 'hr_admin', 'super_admin'].includes(role);
  const isAuditor = role === 'auditor';

  const [tab, setTab] = useState('runs');
  const sorted = runs.slice().sort((a, b) => b.month.localeCompare(a.month));
  const [runId, setRunId] = useState(sorted[0]?.id || '');
  const [buildOpen, setBuildOpen] = useState(false);
  const [nextMonth, setNextMonth] = useState(() => { const d = new Date(); d.setMonth(d.getMonth() + 1); return d.toISOString().slice(0, 7); });
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const [reviseOpen, setReviseOpen] = useState(false);
  const [reviseForm, setReviseForm] = useState({ employeeId: '', newCtc: '', effectiveDate: todayISO(), reason: '' });
  const [reportRunId, setReportRunId] = useState(sorted.find((r) => r.status === 'Locked')?.id || sorted[0]?.id || '');
  const [slipPreview, setSlipPreview] = useState<{ runId: string; empId: string } | null>(null);
  const [runError, setRunError] = useState('');

  const selected = runs.find((r) => r.id === runId) || sorted[0];
  const reportRun = runs.find((r) => r.id === reportRunId) || selected;
  const approveBlocked = selected?.status === 'Pending Approval' && [selected.submittedBy, selected.createdBy].includes(fullName(employees.find((e) => e.id === account?.employeeId) || { firstName: '', lastName: '' }));

  const build = () => {
    if (!/^\d{4}-\d{2}$/.test(nextMonth)) { setRunError('Pick a valid month.'); return; }
    const res = buildRun(nextMonth, notes);
    if (!res.ok) { setRunError(res.message); return; }
    toast(res.message, 'success');
    setBuildOpen(false); setNotes(''); setRunError('');
    if (res.runId) { setRunId(res.runId); setReportRunId(res.runId); }
  };

  const doSubmit = () => { if (!selected) return; const r = submitRun(selected.id); toast(r.message, r.ok ? 'success' : 'error'); };
  const doApprove = () => { if (!selected) return; const r = approveRun(selected.id); toast(r.message, r.ok ? 'success' : 'error'); };
  const doReturn = () => { if (!selected) return; const r = returnRun(selected.id); toast(r.message, r.ok ? 'info' : 'error'); };
  const doRecalculate = () => { if (!selected) return; const r = buildRun(selected.month, selected.notes); toast(r.message, r.ok ? 'success' : 'error'); };
  const doLock = () => { if (!selected) return; const r = lockRun(selected.id); toast(r.message, r.ok ? 'success' : 'error'); };

  const downloadPayslip = (run: PayrollRun, empId: string) => {
    const emp = employees.find((e) => e.id === empId); const slip = run.payslips.find((p) => p.employeeId === empId);
    if (!emp || !slip) { toast('Payslip data not found.', 'error'); return; }
    payslipPDF(emp, run, slip, settings); toast(`Payslip PDF downloaded for ${fullName(emp)}.`, 'success');
  };

  const filteredPayslips = (selected?.payslips || []).filter((p) => { const e = employees.find((x) => x.id === p.employeeId); return !search || `${fullName(e || { firstName: '', lastName: '' })} ${p.employeeId}`.toLowerCase().includes(search.toLowerCase()); });
  const selectedEmp = slipPreview ? employees.find((e) => e.id === slipPreview.empId) : null;
  const previewRun = slipPreview ? runs.find((r) => r.id === slipPreview.runId) : null;
  const previewSlip = previewRun?.payslips.find((p) => p.employeeId === slipPreview?.empId);

  const structureEmps = employees.filter((e) => e.status !== 'Terminated').filter((e) => { const q = search.trim().toLowerCase(); return !q || `${fullName(e)} ${e.id} ${e.designation}`.toLowerCase().includes(q); });
  const approvedUnpaid = claims.filter((c) => c.status === 'Approved' && !c.paidInRunId);

  const reportRows = (kind: 'register' | 'bank' | 'tax' | 'cost') => {
    if (!reportRun) return { headers: [] as string[], rows: [] as (string | number)[][] };
    const base = reportRun.payslips.map((p) => { const e = employees.find((x) => x.id === p.employeeId)!; const dept = departments.find((d) => d.id === e?.departmentId); return { p, e, dept }; }).filter((x) => x.e);
    if (kind === 'register') return { headers: ['Employee ID', 'Name', 'Department', 'Cost Center', 'Days Payable', 'LOP Days', 'Overtime', 'Reimbursement', 'Gross', 'Deductions', 'Net Pay'], rows: base.map(({ p, e, dept }) => [e.id, fullName(e), dept?.name || '', e.costCenterId, p.daysPayable, p.lopDays, p.overtimePay, p.reimbursement, p.grossEarnings, p.totalDeductions, p.netPay]) };
    if (kind === 'bank') return { headers: ['Beneficiary Name', 'Employee ID', 'Bank', 'Account Number', 'IFSC', 'Amount (INR)', 'Mode'], rows: base.filter(({ p }) => p.netPay > 0).map(({ p, e }) => [fullName(e), e.id, e.bankName, e.bankAccount, e.bankIfsc, p.netPay, 'NEFT']) };
    if (kind === 'tax') return { headers: ['Employee ID', 'Name', 'PAN', 'UAN', 'Gross Earnings', 'TDS Deducted', 'Net Pay'], rows: base.map(({ p, e }) => { const tds = p.lines.filter((l) => /TDS/i.test(l.label)).reduce((a, l) => a + l.amount, 0); return [e.id, fullName(e), e.pan, e.uan, p.grossEarnings, tds, p.netPay]; }) };
    const map = new Map<string, { name: string; count: number; gross: number; net: number }>();
    base.forEach(({ p, e }) => { const dept = departments.find((d) => d.id === e.departmentId); const key = dept?.name || 'Unassigned'; const cur = map.get(key) || { name: key, count: 0, gross: 0, net: 0 }; cur.count++; cur.gross += p.grossEarnings; cur.net += p.netPay; map.set(key, cur); });
    return { headers: ['Department', 'Employees', 'Total Gross', 'Total Net'], rows: Array.from(map.values()).map((x) => [x.name, x.count, x.gross, x.net]) };
  };

  const exportReport = (kind: 'register' | 'bank' | 'tax' | 'cost', fmt: 'csv' | 'xlsx' | 'pdf') => {
    if (!reportRun) return;
    const { headers, rows } = reportRows(kind);
    const name = `${kind}_${reportRun.month}`;
    if (fmt === 'csv') exportCSV(name, headers, rows);
    else if (fmt === 'xlsx') exportXLSX(name, [{ name: kind.toUpperCase(), headers, rows }]);
    else exportTablePDF({ filename: `${name}.pdf`, title: `${kind === 'bank' ? 'Bank Advice (NEFT)' : kind === 'tax' ? 'Tax Summary' : kind === 'cost' ? 'Cost Center Summary' : 'Payroll Register'} — ${reportRun.periodLabel}`, subtitle: `Status: ${reportRun.status} · ${reportRun.employeeCount} employees`, headers, rows, company: settings.companyName });
    toast(`${name}.${fmt} generated.`, 'success');
  };

  const submitRevision = () => {
    const ctc = Number(reviseForm.newCtc);
    if (!reviseForm.employeeId || !Number.isFinite(ctc) || ctc <= 0 || !reviseForm.reason.trim()) { toast('Select an employee, enter a valid new CTC and give a reason.', 'error'); return; }
    const res = reviseSalary(reviseForm.employeeId, ctc, reviseForm.effectiveDate, reviseForm.reason);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) { setReviseOpen(false); setReviseForm({ employeeId: '', newCtc: '', effectiveDate: todayISO(), reason: '' }); }
  };

  return (
    <div>
      <PageHeader eyebrow="Time & pay" title="Payroll" subtitle="Salary structures, monthly payroll runs, statutory deductions, reimbursement payouts, payslips and bank-ready reports — with segregation of duties between preparer, approver and payer."
        actions={canOperate ? <Button icon={Plus} onClick={() => { setRunError(''); setBuildOpen(true); }}>New payroll run</Button> : <Badge tone="info">Read-only access</Badge>} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Latest run" value={selected?.periodLabel || '—'} icon={Wallet} hint={selected ? `${selected.employeeCount} employees · ${selected.status}` : 'No runs yet'} tone="brand" />
        <StatCard label="Latest net payable" value={selected ? inr(selected.totalNet) : '—'} icon={BadgeIndianRupee} hint={selected ? `Gross ${inr(selected.totalGross)}` : ''} tone="success" />
        <StatCard label="Employer cost" value={selected ? inr(selected.totalEmployerCost) : '—'} icon={Landmark} hint="Gross + employer PF and benefits" tone="purple" />
        <StatCard label="Approved reimbursements" value={inr(approvedUnpaid.reduce((a, c) => a + c.amount, 0))} icon={FileText} hint={`${approvedUnpaid.length} claims to pay`} tone="warning" />
      </div>

      <Tabs className="mb-5" active={tab} onChange={setTab} tabs={[{ id: 'runs', label: 'Payroll runs' }, { id: 'structures', label: 'Salary structures' }, { id: 'reimbursements', label: 'Reimbursement payouts' }, { id: 'reports', label: 'Reports & bank advice' }]} />

      {tab === 'runs' && (
        <div className="grid gap-5 xl:grid-cols-3">
          <div className="space-y-3">
            {sorted.map((r) => (
              <button key={r.id} onClick={() => setRunId(r.id)} className={cn('w-full rounded-2xl border bg-white p-4 text-left transition', selected?.id === r.id ? 'border-brand-300 shadow-md ring-4 ring-brand-50' : 'border-ink-200 hover:border-brand-200')}>
                <div className="flex items-center justify-between gap-2"><p className="font-display text-sm font-bold text-ink-900">{r.periodLabel}</p><Badge tone={STATUS_TONE[r.status]} dot>{r.status}</Badge></div>
                <p className="mt-1 text-[11px] text-ink-500">Pay date {fmtDate(r.payDate)} · cutoff {fmtDate(r.cutoffDate)}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]"><span className="text-ink-500">Net payable</span><span className="text-right font-bold text-ink-900">{inr(r.totalNet)}</span><span className="text-ink-500">Employees</span><span className="text-right font-medium text-ink-700">{r.employeeCount}</span></div>
              </button>
            ))}
            {!sorted.length && <EmptyState icon={Wallet} title="No payroll runs" description="Create a payroll run to calculate salaries for the month." />}
          </div>

          {selected && (
            <div className="space-y-5 xl:col-span-2">
              <Card className="p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div><h3 className="font-display text-lg font-bold text-ink-900">{selected.periodLabel} <span className="text-sm font-medium text-ink-400">· {selected.id}</span></h3><p className="mt-1 text-xs text-ink-500">Created {fmtDate(selected.createdAt)} by {selected.createdBy}{selected.submittedBy ? ` · submitted by ${selected.submittedBy}` : ''}{selected.approvedBy ? ` · approved by ${selected.approvedBy} on ${fmtDate(selected.approvedAt)}` : ''}{selected.lockedAt ? ` · locked ${fmtDate(selected.lockedAt)}` : ''}</p></div>
                  <Badge tone={STATUS_TONE[selected.status]} dot>{selected.status}</Badge>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-ink-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Gross</p><p className="mt-1 text-sm font-bold text-ink-900">{inr(selected.totalGross)}</p></div>
                  <div className="rounded-xl bg-ink-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Deductions</p><p className="mt-1 text-sm font-bold text-ink-900">{inr(selected.totalDeductions)}</p></div>
                  <div className="rounded-xl bg-emerald-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-emerald-600">Net payable</p><p className="mt-1 text-sm font-bold text-emerald-900">{inr(selected.totalNet)}</p></div>
                  <div className="rounded-xl bg-brand-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-brand-600">Employer cost</p><p className="mt-1 text-sm font-bold text-brand-900">{inr(selected.totalEmployerCost)}</p></div>
                </div>
                {selected.notes && <p className="mt-3 text-xs text-ink-600"><b>Notes:</b> {selected.notes}</p>}

                <div className="mt-4 rounded-xl border border-ink-200 p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-ink-400">Approval trail</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                    <Badge tone="neutral">1 · Draft by {selected.createdBy}</Badge><span className="text-ink-300">→</span>
                    <Badge tone={selected.submittedBy ? 'info' : 'neutral'}>2 · Submitted{selected.submittedBy ? ` by ${selected.submittedBy}` : ''}</Badge><span className="text-ink-300">→</span>
                    <Badge tone={selected.approvedBy ? 'success' : 'neutral'}>3 · Approved{selected.approvedBy ? ` by ${selected.approvedBy}` : ''}</Badge><span className="text-ink-300">→</span>
                    <Badge tone={selected.status === 'Locked' ? 'success' : 'neutral'}>4 · Locked & published</Badge>
                  </div>
                </div>

                {selected.status === 'Draft' && canOperate && !isAuditor && <div className="mt-4 flex flex-wrap gap-2"><Button icon={Send} onClick={doSubmit}>Submit for approval</Button><Button variant="secondary" onClick={doRecalculate}>Recalculate draft</Button></div>}
                {selected.status === 'Pending Approval' && (
                  <div className="mt-4">
                    {approveBlocked && <InfoBanner tone="warning" icon={AlertTriangle} title="Segregation of duties">You created or submitted this run, so you cannot approve it. A different HR Admin, Executive or Super Admin must approve.</InfoBanner>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {canApprove && <Button icon={CheckCircle2} disabled={approveBlocked} onClick={doApprove}>Approve payroll run</Button>}
                      {canApprove && <Button variant="secondary" icon={Send} onClick={doReturn}>Return to preparer</Button>}
                    </div>
                  </div>
                )}
                {selected.status === 'Approved' && (
                  <div className="mt-4"><InfoBanner tone="info" title="Approved — ready to lock and publish">Locking generates payslips and notifications for all employees, marks included reimbursement claims as Paid, and freezes the run.</InfoBanner>
                    <div className="mt-2 flex flex-wrap gap-2">{canOperate && <Button icon={Lock} onClick={doLock}>Lock & publish payslips</Button>}<Button variant="secondary" icon={Download} onClick={() => exportReport('register', 'xlsx')}>Download register</Button></div></div>
                )}
                {selected.status === 'Locked' && <div className="mt-4"><InfoBanner tone="success" icon={CheckCircle2} title="Payroll locked and published">Payslips are visible to employees in My Workspace. Bank advice and statutory reports are ready in the Reports tab.</InfoBanner></div>}
              </Card>

              <Card className="overflow-hidden">
                <div className="flex flex-col gap-3 border-b border-ink-100 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div><h3 className="text-sm font-bold text-ink-900">Payslip preview · {selected.payslips.length} employees</h3><p className="text-[11px] text-ink-500">Calculated from attendance (LOP, overtime), approved reimbursements and benefit enrolments.</p></div>
                  <SearchInput value={search} onChange={setSearch} placeholder="Search employee..." className="sm:w-56" />
                </div>
                {!filteredPayslips.length ? <EmptyState icon={FileText} title="No payslips in this run" description="Build the run again to calculate payslips." /> : (
                  <div className="max-h-[460px] overflow-auto"><table className="table-base min-w-[860px]"><thead className="sticky top-0 z-10 bg-white"><tr><th>Employee</th><th>Days</th><th>LOP</th><th>OT pay</th><th>Reimb.</th><th>Gross</th><th>Deductions</th><th>Net pay</th><th className="text-right">Payslip</th></tr></thead><tbody>
                    {filteredPayslips.map((p) => { const e = employees.find((x) => x.id === p.employeeId); return (
                      <tr key={p.employeeId}><td><div className="flex items-center gap-2"><Avatar employee={e} size="xs" /><div><p className="text-xs font-semibold text-ink-800">{e ? fullName(e) : p.employeeId}</p><p className="text-[10px] text-ink-500">{e?.designation}</p></div></div></td><td className="text-xs">{p.daysPayable}</td><td className="text-xs">{p.lopDays ? <span className="font-semibold text-rose-600">{p.lopDays}</span> : '0'}</td><td className="text-xs">{p.overtimePay ? inr(p.overtimePay) : '—'}</td><td className="text-xs">{p.reimbursement ? inr(p.reimbursement) : '—'}</td><td className="text-xs">{inr(p.grossEarnings)}</td><td className="text-xs">{inr(p.totalDeductions)}</td><td className="text-xs font-bold text-ink-900">{inr(p.netPay)}</td>
                        <td className="text-right"><div className="flex justify-end gap-1"><Button size="xs" variant="ghost" onClick={() => setSlipPreview({ runId: selected.id, empId: p.employeeId })}>View</Button><Button size="xs" variant="secondary" icon={Download} onClick={() => downloadPayslip(selected, p.employeeId)}>PDF</Button></div></td></tr>
                    ); })}
                  </tbody></table></div>
                )}
              </Card>
            </div>
          )}
        </div>
      )}

      {tab === 'structures' && (
        <div className="grid gap-5 xl:grid-cols-3">
          <Card className="overflow-hidden xl:col-span-2">
            <div className="flex flex-col gap-3 border-b border-ink-100 p-4 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-bold text-ink-900">Employee salary structures</h3><p className="text-[11px] text-ink-500">CTC split into Basic, HRA, allowances, PF, professional tax, TDS and insurance. Formula-driven from annual CTC.</p></div><SearchInput value={search} onChange={setSearch} placeholder="Search employee..." className="sm:w-56" /></div>
            <div className="max-h-[520px] overflow-auto"><table className="table-base min-w-[760px]"><thead className="sticky top-0 z-10 bg-white"><tr><th>Employee</th><th>Annual CTC</th><th>Monthly basic</th><th>HRA</th><th>PF (12%)</th><th>Monthly gross</th><th className="text-right">Actions</th></tr></thead><tbody>
              {structureEmps.map((e) => { const s = makeSalaryStructure(e.id, e.ctcAnnual, todayISO()); const gross = s.basic + s.hra + s.specialAllowance + s.conveyance + s.otherAllowance; return (
                <tr key={e.id}><td><div className="flex items-center gap-2"><Avatar employee={e} size="xs" /><div><p className="text-xs font-semibold text-ink-800">{fullName(e)}</p><p className="text-[10px] text-ink-500">{e.id} · {e.designation}</p></div></div></td><td className="text-xs font-semibold text-ink-900">{inr(e.ctcAnnual)}</td><td className="text-xs">{inr(s.basic)}</td><td className="text-xs">{inr(s.hra)}</td><td className="text-xs">{inr(s.pfEmployee)}</td><td className="text-xs font-semibold">{inr(gross)}</td>
                  <td className="text-right"><Button size="xs" variant="secondary" disabled={!canOperate || isAuditor} onClick={() => { setReviseOpen(true); setReviseForm({ employeeId: e.id, newCtc: String(e.ctcAnnual), effectiveDate: todayISO(), reason: '' }); }}>Revise salary</Button></td></tr>
              ); })}
            </tbody></table></div>
          </Card>
          <Card className="p-5">
            <h3 className="text-sm font-bold text-ink-900">Recent revisions</h3>
            <p className="mb-3 text-[11px] text-ink-500">Every change is audit-logged with old CTC, new CTC, effective date and approver.</p>
            <div className="space-y-2.5">
              {revisions.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12).map((r) => { const e = employees.find((x) => x.id === r.employeeId); return (
                <div key={r.id} className="rounded-xl border border-ink-100 p-3"><div className="flex items-start justify-between gap-2"><p className="text-xs font-bold text-ink-800">{e ? fullName(e) : r.employeeId}</p><Badge tone="success">+{Math.round(((r.newCtc - r.previousCtc) / Math.max(1, r.previousCtc)) * 100)}%</Badge></div><p className="mt-1 text-[11px] text-ink-600">{inr(r.previousCtc)} → <b>{inr(r.newCtc)}</b></p><p className="mt-0.5 text-[11px] text-ink-500">Effective {fmtDate(r.effectiveDate)} · {r.reason}</p></div>
              ); })}
              {!revisions.length && <p className="text-xs text-ink-500">No revisions recorded.</p>}
            </div>
            {canOperate && !isAuditor && <Button className="mt-4 w-full" variant="secondary" icon={Plus} onClick={() => { setReviseOpen(true); setReviseForm({ employeeId: '', newCtc: '', effectiveDate: todayISO(), reason: '' }); }}>New salary revision</Button>}
          </Card>
        </div>
      )}

      {tab === 'reimbursements' && (
        <Card className="overflow-hidden">
          <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Approved reimbursement claims awaiting payout</h3><p className="text-[11px] text-ink-500">Final-approved expense claims are added to the next payroll draft and marked Paid when the run is locked.</p></div>
          {!approvedUnpaid.length ? <EmptyState icon={CheckCircle2} title="No reimbursements pending payout" description="All approved claims have been paid in a locked payroll run." /> : (
            <div className="overflow-x-auto"><table className="table-base min-w-[700px]"><thead><tr><th>Claim</th><th>Employee</th><th>Category</th><th>Submitted</th><th>Amount</th><th>Status</th></tr></thead><tbody>
              {approvedUnpaid.map((c) => { const e = employees.find((x) => x.id === c.employeeId); return <tr key={c.id}><td className="text-xs font-semibold text-ink-800">{c.id}<p className="text-[11px] font-normal text-ink-500">{c.title}</p></td><td className="text-xs">{e ? fullName(e) : c.employeeId}</td><td><Badge tone="neutral">{c.category}</Badge></td><td className="text-xs text-ink-500">{fmtDate(c.submittedAt || c.date)}</td><td className="text-xs font-bold text-ink-900">{inr(c.amount)}</td><td><Badge tone="success">Approved · unpaid</Badge></td></tr>; })}
            </tbody></table></div>
          )}
          <div className="flex items-center justify-between border-t border-ink-100 bg-ink-50/50 px-4 py-3 text-xs"><span className="font-semibold text-ink-600">Total to reimburse in next run</span><span className="font-display text-base font-bold text-ink-900">{inr(approvedUnpaid.reduce((a, c) => a + c.amount, 0))}</span></div>
        </Card>
      )}

      {tab === 'reports' && (
        <div className="space-y-5">
          <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between">
            <Field label="Select payroll run" className="sm:w-72"><Select value={reportRun?.id || ''} onChange={(e) => setReportRunId(e.target.value)}>{sorted.map((r) => <option key={r.id} value={r.id}>{r.periodLabel} — {r.status}</option>)}</Select></Field>
            <p className="text-[11px] text-ink-500">Reports reflect the selected run's current data. Export as CSV, XLSX or formatted PDF.</p>
          </Card>
          {reportRun && (['register', 'bank', 'tax', 'cost'] as const).map((kind) => {
            const { headers, rows } = reportRows(kind);
            const titles = { register: ['Payroll register', 'Full earnings and deductions for every employee in the run.'], bank: ['Bank advice — NEFT', 'Beneficiary-wise transfer file with account, IFSC and net amount.'], tax: ['Tax summary', 'PAN, UAN, gross earnings and TDS deducted per employee.'], cost: ['Cost center / department summary', 'Headcount, gross and net grouped by department.'] };
            return (
              <Card key={kind} className="overflow-hidden">
                <div className="flex flex-col gap-2 border-b border-ink-100 p-4 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-bold text-ink-900">{titles[kind][0]}</h3><p className="text-[11px] text-ink-500">{titles[kind][1]}</p></div><div className="flex gap-2"><Button size="xs" variant="secondary" icon={Download} onClick={() => exportReport(kind, 'csv')}>CSV</Button><Button size="xs" variant="secondary" icon={FileSpreadsheet} onClick={() => exportReport(kind, 'xlsx')}>XLSX</Button><Button size="xs" variant="secondary" icon={FileText} onClick={() => exportReport(kind, 'pdf')}>PDF</Button></div></div>
                <div className="max-h-[280px] overflow-auto"><table className="table-base min-w-[720px]"><thead className="sticky top-0 z-10 bg-white"><tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.slice(0, 100).map((r, i) => <tr key={i}>{r.map((cell, j) => <td key={j} className={cn('text-xs', j === 0 && 'font-semibold text-ink-800')}>{cell}</td>)}</tr>)}</tbody></table></div>
                {rows.length > 100 && <p className="border-t border-ink-100 px-4 py-2 text-[11px] text-ink-400">Showing first 100 rows. Export to get the full report.</p>}
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={buildOpen} onClose={() => setBuildOpen(false)} title="New payroll run" description="Builds a draft from active employees: salary structures, attendance LOP and overtime, approved reimbursements and benefit deductions." size="md" footer={<><Button variant="secondary" onClick={() => setBuildOpen(false)}>Cancel</Button><Button icon={Play} onClick={build}>Build payroll draft</Button></>}>
        {runError && <InfoBanner tone="danger" title="Cannot build run">{runError}</InfoBanner>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Payroll month" required hint="A run already existing for this month cannot be duplicated."><Input type="month" value={nextMonth} onChange={(e) => setNextMonth(e.target.value)} /></Field>
          <Field label="Pay date"><Input type="date" disabled value={nextMonth ? `${nextMonth}-28` : ''} /></Field>
          <Field label="Notes for approver" className="sm:col-span-2"><Textarea className="min-h-[70px]" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Includes annual bonus for Sales, revised structures effective this month" /></Field>
        </div>
        <InfoBanner tone="brand" className="mt-4" title="Maker-checker workflow">Payroll Officer prepares and submits → HR Admin / Executive / Super Admin approves (cannot be the same person) → Payroll Officer locks and publishes payslips.</InfoBanner>
      </Modal>

      <Modal open={reviseOpen} onClose={() => setReviseOpen(false)} title="Revise salary" description="CTC is split into a new salary structure. The change is effective from the chosen date and is audit-logged." size="md" footer={<><Button variant="secondary" onClick={() => setReviseOpen(false)}>Cancel</Button><Button onClick={submitRevision}>Apply revision</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Employee" required className="sm:col-span-2"><Select value={reviseForm.employeeId} onChange={(e) => { const emp = employees.find((x) => x.id === e.target.value); setReviseForm({ ...reviseForm, employeeId: e.target.value, newCtc: emp ? String(emp.ctcAnnual) : reviseForm.newCtc }); }}><option value="">Select employee</option>{employees.filter((e) => e.status !== 'Terminated').map((e) => <option key={e.id} value={e.id}>{fullName(e)} — current {inr(e.ctcAnnual)}</option>)}</Select></Field>
          <Field label="New annual CTC (₹)" required><Input type="number" min={100000} step={50000} value={reviseForm.newCtc} onChange={(e) => setReviseForm({ ...reviseForm, newCtc: e.target.value })} /></Field>
          <Field label="Effective date" required><Input type="date" value={reviseForm.effectiveDate} onChange={(e) => setReviseForm({ ...reviseForm, effectiveDate: e.target.value })} /></Field>
          <Field label="Reason" required className="sm:col-span-2"><Textarea className="min-h-[70px]" value={reviseForm.reason} onChange={(e) => setReviseForm({ ...reviseForm, reason: e.target.value })} placeholder="e.g. Annual appraisal increment, promotion to Senior Engineer" /></Field>
        </div>
      </Modal>

      <Modal open={!!slipPreview && !!previewSlip} onClose={() => setSlipPreview(null)} title="Payslip preview" description={selectedEmp && previewRun ? `${fullName(selectedEmp)} · ${previewRun.periodLabel} · ${previewRun.status}` : ''} size="lg" footer={<><Button variant="secondary" onClick={() => setSlipPreview(null)}>Close</Button>{slipPreview && <Button icon={Download} onClick={() => { if (previewRun) downloadPayslip(previewRun, slipPreview.empId); }}>Download PDF</Button>}</>}>
        {previewSlip && selectedEmp && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-ink-900 p-4 text-white"><div><p className="text-[10px] uppercase tracking-wide text-slate-400">{settings.companyName}</p><p className="mt-0.5 font-display text-lg font-bold">{fullName(selectedEmp)}</p><p className="text-xs text-slate-300">{selectedEmp.designation} · {selectedEmp.id}</p></div><div className="text-right"><p className="text-[10px] uppercase tracking-wide text-slate-400">Net pay</p><p className="font-display text-2xl font-bold">{inr(previewSlip.netPay)}</p></div></div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4"><div className="rounded-xl border border-ink-200 p-3"><p className="text-[10px] text-ink-400">Days payable</p><p className="font-bold text-ink-900">{previewSlip.daysPayable}</p></div><div className="rounded-xl border border-ink-200 p-3"><p className="text-[10px] text-ink-400">LOP days</p><p className="font-bold text-ink-900">{previewSlip.lopDays}</p></div><div className="rounded-xl border border-ink-200 p-3"><p className="text-[10px] text-ink-400">Overtime</p><p className="font-bold text-ink-900">{inr(previewSlip.overtimePay)}</p></div><div className="rounded-xl border border-ink-200 p-3"><p className="text-[10px] text-ink-400">Reimbursement</p><p className="font-bold text-ink-900">{inr(previewSlip.reimbursement)}</p></div></div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div><h4 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-emerald-600">Earnings</h4><table className="table-base"><tbody>{previewSlip.lines.filter((l) => l.type === 'earning').map((l, i) => <tr key={i}><td className="text-xs text-ink-600">{l.label}</td><td className="text-right text-xs font-medium text-ink-800">{inr(l.amount)}</td></tr>)}<tr className="bg-ink-50"><td className="text-xs font-bold">Gross earnings</td><td className="text-right text-xs font-bold">{inr(previewSlip.grossEarnings)}</td></tr></tbody></table></div>
              <div><h4 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-rose-600">Deductions</h4><table className="table-base"><tbody>{previewSlip.lines.filter((l) => l.type === 'deduction').map((l, i) => <tr key={i}><td className="text-xs text-ink-600">{l.label}</td><td className="text-right text-xs font-medium text-ink-800">{inr(l.amount)}</td></tr>)}<tr className="bg-ink-50"><td className="text-xs font-bold">Total deductions</td><td className="text-right text-xs font-bold">{inr(previewSlip.totalDeductions)}</td></tr></tbody></table></div>
            </div>
            <p className="mt-4 text-[11px] text-ink-500">Payslips are visible to employees only after the run is locked and published. This preview is available to payroll, HR, executive and auditor roles.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
