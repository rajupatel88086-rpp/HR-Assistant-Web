import { useMemo, useState } from 'react';
import { Check, CreditCard, FileText, Plus, ReceiptText, ScanLine, Upload, X } from 'lucide-react';
import { useAppStore } from '../store';
import { EXPENSE_POLICY } from '../data/seed/pay';
import type { ExpenseCategory, ExpenseClaim } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, Select, StatCard, Tabs, Textarea, toast } from '../components/ui';
import { fmtDate, fullName, inr, todayISO } from '../lib/utils';

const CATEGORIES: ExpenseCategory[] = ['Travel', 'Meals', 'Hotel', 'Internet', 'Equipment', 'Mileage', 'Per Diem', 'Other'];
const TONE: Record<ExpenseClaim['status'], 'neutral' | 'warning' | 'info' | 'success' | 'danger'> = { Draft: 'neutral', 'Pending Manager': 'warning', 'Pending Finance': 'info', Approved: 'success', Rejected: 'danger', Paid: 'success' };

export default function Expenses() {
  const employees = useAppStore((s) => s.employees);
  const accounts = useAppStore((s) => s.accounts);
  const session = useAppStore((s) => s.session);
  const claims = useAppStore((s) => s.expenseClaims);
  const cards = useAppStore((s) => s.corpCardTransactions);
  const submitExpense = useAppStore((s) => s.submitExpense);
  const submitDraft = useAppStore((s) => s.submitDraftExpense);
  const approveExpense = useAppStore((s) => s.approveExpense);
  const rejectExpense = useAppStore((s) => s.rejectExpense);
  const reconcile = useAppStore((s) => s.reconcileCardTransaction);
  const account = accounts.find((a) => a.id === session?.accountId);
  const me = employees.find((e) => e.id === account?.employeeId);
  const role = account?.role || 'employee';
  const isHr = ['super_admin', 'hr_admin'].includes(role);
  const isFinance = ['payroll_officer', 'hr_admin', 'super_admin'].includes(role);
  const isManager = role === 'manager';
  const isViewer = ['auditor', 'executive'].includes(role);
  const teamIds = useMemo(() => me ? [me.id, ...employees.filter((e) => e.managerId === me.id).map((e) => e.id)] : [], [employees, me]);

  const [tab, setTab] = useState('my');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ category: 'Travel' as ExpenseCategory, title: '', date: todayISO(), amount: '', notes: '', receiptName: '', ocrScanned: false, merchant: '' });
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [detail, setDetail] = useState<ExpenseClaim | null>(null);

  const mine = claims.filter((c) => c.employeeId === me?.id).sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
  const managerQueue = claims.filter((c) => c.status === 'Pending Manager' && c.employeeId !== me?.id && (isManager ? teamIds.includes(c.employeeId) : isHr));
  const financeQueue = claims.filter((c) => c.status === 'Pending Finance' && (isFinance || isManager));
  const allScope = isHr || isFinance || isViewer ? claims : isManager ? claims.filter((c) => teamIds.includes(c.employeeId)) : mine;
  const myCards = isFinance || isHr ? cards : cards.filter((c) => c.cardHolderId === me?.id);
  const pendingForMe = managerQueue.length + (isFinance ? financeQueue.length : 0);
  const limit = EXPENSE_POLICY[form.category] || 5000;
  const POLICY_NOTES: Record<ExpenseCategory, string> = { Travel: 'Economy airfare, trains and airport transfers for approved business travel. Book 7+ days in advance where possible.', Meals: 'Client meals and team meals during approved business activity. Alcohol is not reimbursable.', Hotel: 'Standard rooms at approved business hotels. Use preferred partners where available.', Internet: 'Monthly broadband or hotspot reimbursement for remote and hybrid work.', Equipment: 'Work-from-home chair, desk, monitor and accessories with manager pre-approval.', Mileage: 'Personal vehicle used for business travel, at the prevailing per-km rate.', 'Per Diem': 'Daily allowance for domestic and international business travel meals and incidentals.', Other: 'Any other genuine business expense with a clear purpose and receipt.' };
  const myApproved = mine.filter((c) => ['Approved', 'Paid'].includes(c.status)).reduce((a, c) => a + c.amount, 0);

  const submit = (asDraft: boolean) => {
    const amount = Number(form.amount);
    if (!form.title.trim() || !Number.isFinite(amount) || amount <= 0) { toast('Enter a claim title and a valid amount.', 'error'); return; }
    const res = submitExpense({ category: form.category, title: form.title.trim(), date: form.date, amount, notes: form.notes, receiptName: form.receiptName || undefined, ocrScanned: form.ocrScanned, merchant: form.merchant || undefined }, !asDraft);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) { setOpen(false); setForm({ category: 'Travel', title: '', date: todayISO(), amount: '', notes: '', receiptName: '', ocrScanned: false, merchant: '' }); setTab('my'); }
  };

  const simulateOcr = () => {
    const merchant = form.receiptName ? form.receiptName.replace(/\.(pdf|png|jpg|jpeg)$/i, '').replace(/[_-]+/g, ' ') : 'Receipt';
    setForm((f) => ({ ...f, ocrScanned: true, merchant, title: f.title || `Expense — ${merchant}`, notes: f.notes || `Auto-extracted by OCR: merchant "${merchant}", amount ₹${f.amount || '—'}, date ${f.date}. Please verify before submitting.` }));
    toast('Receipt scanned (simulated OCR). Merchant and notes were prefilled — please verify the amount.', 'info');
  };

  const act = (c: ExpenseClaim, approve: boolean) => {
    if (!approve) { setRejectId(c.id); setRejectNote(''); return; }
    const res = approveExpense(c.id); toast(res.message, res.ok ? 'success' : 'error');
  };

  const claimEmp = (c: ExpenseClaim) => employees.find((e) => e.id === c.employeeId);
  const claimRow = (c: ExpenseClaim, showEmp = false, actions?: React.ReactNode) => (
    <tr key={c.id}>
      {showEmp && <td><div className="flex items-center gap-2"><Avatar employee={claimEmp(c)} size="xs" /><span className="text-xs font-semibold text-ink-800">{claimEmp(c) ? fullName(claimEmp(c)!) : c.employeeId}</span></div></td>}
      <td><button onClick={() => setDetail(c)} className="text-left"><p className="text-xs font-semibold text-ink-800 hover:text-brand-600">{c.title}</p><p className="text-[11px] text-ink-500">{c.id} · {c.category} · {fmtDate(c.date)}</p></button></td>
      <td className="text-xs font-bold text-ink-900">{inr(c.amount)}</td>
      <td><Badge tone={TONE[c.status]}>{c.status}</Badge>{c.policyException && <Badge tone="danger" className="ml-1">Above policy</Badge>}</td>
      <td>{actions}</td>
    </tr>
  );

  return (
    <div>
      <PageHeader eyebrow="Time & pay" title="Expenses & reimbursements" subtitle="Submit claims with receipts and OCR assist, route through manager and finance approval, enforce category policy limits, and reconcile corporate card spend."
        actions={<Button icon={Plus} onClick={() => setOpen(true)}>New claim</Button>} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="My claims this year" value={mine.length} icon={ReceiptText} hint={`${mine.filter((c) => c.status === 'Draft').length} drafts`} tone="brand" />
        <StatCard label="Approved / paid to me" value={inr(myApproved)} icon={Check} hint="Reimbursed or queued in payroll" tone="success" />
        <StatCard label="Awaiting my approval" value={pendingForMe} icon={FileText} hint={isManager ? 'Manager queue' : isFinance ? 'Manager + finance queues' : 'Not an approver'} tone={pendingForMe ? 'warning' : 'neutral'} />
        <StatCard label="Policy exceptions" value={allScope.filter((c) => c.policyException).length} icon={ReceiptText} hint="Claims above category limit need finance review" tone="danger" />
      </div>

      <Tabs className="mb-5" active={tab} onChange={setTab} tabs={[{ id: 'my', label: 'My claims' }, ...(isManager || isFinance || isHr ? [{ id: 'approvals', label: `Approvals${pendingForMe ? ` (${pendingForMe})` : ''}` }] : []), { id: 'card', label: 'Corporate card' }, ...(!isViewer ? [{ id: 'policy', label: 'Policy limits' }] : []), ...(isHr || isViewer || isFinance ? [{ id: 'all', label: 'All claims' }] : [])]} />

      {tab === 'my' && (
        <Card className="overflow-hidden">
          <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">My expense claims</h3><p className="text-[11px] text-ink-500">Drafts can be submitted later. Approved claims are paid with the next payroll run or via finance reimbursement.</p></div>
          {!mine.length ? <EmptyState icon={ReceiptText} title="No expense claims yet" description="Submit travel, meals, internet or equipment claims with a receipt." action={<Button size="sm" icon={Plus} onClick={() => setOpen(true)}>New claim</Button>} /> : (
            <div className="overflow-x-auto"><table className="table-base min-w-[760px]"><thead><tr><th>Claim</th><th>Amount</th><th>Status</th><th className="text-right">Actions</th></tr></thead><tbody>
              {mine.map((c) => claimRow(c, false, <div className="flex justify-end gap-1">{c.status === 'Draft' && <Button size="xs" onClick={() => { submitDraft(c.id); toast('Draft submitted for approval.', 'success'); }}>Submit</Button>}{c.status === 'Pending Manager' && c.employeeId === me?.id && <Button size="xs" variant="ghost" onClick={() => setDetail(c)}>View</Button>}{c.status === 'Approved' && <span className="text-[11px] text-emerald-600">Will be paid in next payroll</span>}{c.status === 'Paid' && <span className="text-[11px] text-ink-400">Paid</span>}</div>))}
            </tbody></table></div>
          )}
        </Card>
      )}

      {tab === 'approvals' && (
        <div className="space-y-5">
          {managerQueue.length > 0 && (
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-ink-100 p-4"><div><h3 className="text-sm font-bold text-ink-900">Manager approvals</h3><p className="text-[11px] text-ink-500">First-level approval of team claims. Policy exceptions are flagged for finance.</p></div><Badge tone="warning">{managerQueue.length} pending</Badge></div>
              <div className="overflow-x-auto"><table className="table-base min-w-[820px]"><thead><tr><th>Employee</th><th>Claim</th><th>Amount</th><th>Status</th><th className="text-right">Decision</th></tr></thead><tbody>
                {managerQueue.map((c) => claimRow(c, true, <div className="flex justify-end gap-1"><Button size="xs" icon={Check} onClick={() => act(c, true)}>Approve</Button><Button size="xs" variant="secondary" icon={X} onClick={() => act(c, false)}>Reject</Button></div>))}
              </tbody></table></div>
            </Card>
          )}
          {financeQueue.length > 0 && (
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-ink-100 p-4"><div><h3 className="text-sm font-bold text-ink-900">Finance approvals</h3><p className="text-[11px] text-ink-500">Second-level approval by Payroll Officer / HR Admin after manager sign-off. Approved claims are reimbursed in the next payroll run.</p></div><Badge tone="warning">{financeQueue.length} pending</Badge></div>
              <div className="overflow-x-auto"><table className="table-base min-w-[820px]"><thead><tr><th>Employee</th><th>Claim</th><th>Amount</th><th>Status</th><th className="text-right">Decision</th></tr></thead><tbody>
                {financeQueue.map((c) => claimRow(c, true, <div className="flex justify-end gap-1">{isFinance && <><Button size="xs" icon={Check} onClick={() => act(c, true)}>Approve & reimburse</Button><Button size="xs" variant="secondary" icon={X} onClick={() => act(c, false)}>Reject</Button></>}</div>))}
              </tbody></table></div>
            </Card>
          )}
          {!managerQueue.length && !financeQueue.length && <EmptyState icon={Check} title="You are all caught up" description="No expense claims are waiting for your approval." />}
        </div>
      )}

      {tab === 'card' && (
        <Card className="overflow-hidden">
          <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Corporate card transactions</h3><p className="text-[11px] text-ink-500">Reconcile card spend against approved or submitted expense claims. Reconciled transactions are locked from further changes.</p></div>
          {!myCards.length ? <EmptyState icon={CreditCard} title="No corporate card transactions" description="Card transactions will appear here once issued." /> : (
            <div className="overflow-x-auto"><table className="table-base min-w-[820px]"><thead><tr><th>Date</th><th>Card holder</th><th>Merchant</th><th>Amount</th><th>Status</th><th className="text-right">Action</th></tr></thead><tbody>
              {myCards.map((t) => { const holder = employees.find((e) => e.id === t.cardHolderId); const matched = t.matchedClaimId ? claims.find((c) => c.id === t.matchedClaimId) : undefined; return (
                <tr key={t.id}><td className="text-xs text-ink-600">{fmtDate(t.date)}</td><td className="text-xs font-semibold text-ink-800">{holder ? fullName(holder) : t.cardHolderId}</td><td><p className="text-xs font-medium text-ink-800">{t.merchant}</p>{matched && <p className="text-[11px] text-ink-500">Matched to {matched.id} · {matched.title}</p>}</td><td className="text-xs font-bold text-ink-900">{inr(t.amount)}</td><td><Badge tone={t.status === 'Reconciled' ? 'success' : t.status === 'Matched' ? 'info' : 'warning'}>{t.status}</Badge></td>
                  <td className="text-right">{t.status !== 'Reconciled' && isFinance ? <Button size="xs" onClick={() => { reconcile(t.id); toast('Transaction reconciled.', 'success'); }}>Reconcile</Button> : <span className="text-[11px] text-ink-400">{t.status === 'Reconciled' ? 'Complete' : 'Finance only'}</span>}</td></tr>
              ); })}
            </tbody></table></div>
          )}
        </Card>
      )}

      {tab === 'policy' && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {CATEGORIES.map((cat) => { const p = EXPENSE_POLICY[cat] || 5000; return (
            <Card key={cat} className="p-5"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">{cat}</p><p className="mt-1 font-display text-xl font-bold text-ink-900">{inr(p)}</p><p className="mt-1 text-[11px] text-ink-500">per claim limit</p><p className="mt-3 text-xs leading-relaxed text-ink-600">{POLICY_NOTES[cat]}</p><Badge tone="neutral" className="mt-3">Receipt required</Badge></Card>
          ); })}
        </div>
      )}

      {tab === 'all' && (
        <Card className="overflow-hidden">
          <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">All expense claims</h3><p className="text-[11px] text-ink-500">Read-only view across the company for finance, HR, executives and auditors.</p></div>
          <div className="overflow-x-auto"><table className="table-base min-w-[760px]"><thead><tr><th>Employee</th><th>Claim</th><th>Amount</th><th>Status</th><th></th></tr></thead><tbody>{allScope.slice().sort((a, b) => (b.submittedAt || b.date).localeCompare(a.submittedAt || a.date)).map((c) => claimRow(c, true, <Button size="xs" variant="ghost" onClick={() => setDetail(c)}>Details</Button>))}</tbody></table></div>
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="New expense claim" description="Claims within the category limit route to your manager then finance. Claims above the limit are flagged as policy exceptions for finance review." size="lg"
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button variant="secondary" onClick={() => submit(true)}>Save as draft</Button><Button icon={Plus} onClick={() => submit(false)}>Submit claim</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" required><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}>{CATEGORIES.map((c) => <option key={c} value={c}>{c} — limit {inr(EXPENSE_POLICY[c] || 5000)}</option>)}</Select></Field>
          <Field label="Expense date" required><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="Claim title" required className="sm:col-span-2"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Mumbai client visit — cab fare" /></Field>
          <Field label="Amount (₹)" required hint={`Policy limit for ${form.category}: ${inr(limit)}.`}><Input type="number" min={1} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0" /></Field>
          <Field label="Receipt" hint="Simulated upload. File name is stored with the claim.">
            <label className="flex h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-dashed border-ink-300 px-3 text-xs font-semibold text-ink-600 hover:border-brand-400 hover:bg-brand-50/40"><Upload className="h-4 w-4 text-brand-600" /><span className="truncate">{form.receiptName || 'Upload receipt (PDF / image)'}</span><input type="file" accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setForm({ ...form, receiptName: f.name, ocrScanned: false, merchant: '' }); }} /></label>
          </Field>
          {form.receiptName && (
            <div className="sm:col-span-2">
              {form.ocrScanned ? (
                <InfoBanner tone="success" icon={ScanLine} title={`OCR complete (simulated) — merchant: ${form.merchant}`}>Extracted details were filled in the title and notes. OCR is simulated in this demo; no real document AI runs.</InfoBanner>
              ) : <Button size="sm" variant="secondary" icon={ScanLine} onClick={simulateOcr}>Scan receipt with OCR (simulate)</Button>}
            </div>
          )}
          <Field label="Notes / business purpose" className="sm:col-span-2"><Textarea className="min-h-[70px]" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Who did you meet, why was the expense necessary?" /></Field>
          {Number(form.amount) > limit && <div className="sm:col-span-2"><InfoBanner tone="warning" title="Above policy limit">This claim exceeds the {form.category} limit of {inr(limit)} by {inr(Number(form.amount) - limit)}. It will be marked as a policy exception and needs Finance approval.</InfoBanner></div>}
        </div>
      </Modal>

      <Modal open={!!rejectId} onClose={() => setRejectId(null)} title="Reject expense claim" description="The employee sees your note and can resubmit with corrections." size="md" footer={<><Button variant="secondary" onClick={() => setRejectId(null)}>Cancel</Button><Button variant="danger" icon={X} onClick={() => { if (!rejectId) return; const res = rejectExpense(rejectId, rejectNote || 'Not supported by policy'); toast(res.message, res.ok ? 'success' : 'error'); setRejectId(null); }}>Reject claim</Button></>}>
        <Field label="Reason for rejection" required><Textarea className="min-h-[80px]" value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} placeholder="e.g. Receipt missing, amount exceeds policy limit" /></Field>
      </Modal>

      <Modal open={!!detail} onClose={() => setDetail(null)} title="Expense claim details" description={detail ? `${detail.id} · ${detail.title}` : ''} size="md" footer={<Button onClick={() => setDetail(null)}>Close</Button>}>
        {detail && (() => { const e = claimEmp(detail); return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2"><Badge tone={TONE[detail.status]}>{detail.status}</Badge><Badge tone="neutral">{detail.category}</Badge>{detail.policyException && <Badge tone="danger">Above policy limit</Badge>}{detail.ocrScanned && <Badge tone="info"><ScanLine className="h-3 w-3" /> OCR scanned</Badge>}</div>
            <dl className="grid grid-cols-2 gap-4 text-xs">
              <div><dt className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Employee</dt><dd className="mt-0.5 font-semibold text-ink-800">{e ? fullName(e) : detail.employeeId}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Amount</dt><dd className="mt-0.5 font-semibold text-ink-900">{inr(detail.amount)}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Expense date</dt><dd className="mt-0.5 text-ink-700">{fmtDate(detail.date)}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Policy limit</dt><dd className="mt-0.5 text-ink-700">{inr(detail.policyLimit)}</dd></div>
              <div className="col-span-2"><dt className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Receipt</dt><dd className="mt-0.5 text-ink-700">{detail.receiptName || 'No receipt attached'}{detail.merchant ? ` · merchant: ${detail.merchant}` : ''}</dd></div>
              <div className="col-span-2"><dt className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Notes</dt><dd className="mt-0.75 leading-relaxed text-ink-600">{detail.notes || '—'}</dd></div>
            </dl>
            {(detail.managerAction || detail.financeAction) && <div className="rounded-xl border border-ink-200 p-3 text-[11px] text-ink-600"><p className="font-bold text-ink-800">Approval trail</p>{detail.managerAction && <p className="mt-1">Manager: {detail.managerAction.by} · {fmtDate(detail.managerAction.at)}</p>}{detail.financeAction && <p className="mt-0.5">Finance: {detail.financeAction.by} · {fmtDate(detail.financeAction.at)}{detail.financeAction.note ? ` · “${detail.financeAction.note}”` : ''}</p>}</div>}
          </div>
        ); })()}
      </Modal>
    </div>
  );
}
