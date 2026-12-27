import { useState } from 'react';
import { BadgeIndianRupee, CheckCircle2, Download, FileSignature, KeyRound, LogOut, MessageSquareText, Plus, UserMinus } from 'lucide-react';
import { useAppStore } from '../store';
import type { OffboardingRecord } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, Select, StatCard, Textarea, statusTone, toast } from '../components/ui';
import { CHART_COLORS } from '../components/charts';
import { letterPDF } from '../lib/exports';
import { cn, fmtDate, fullName, inr, todayISO } from '../lib/utils';

export default function Offboarding() {
  const employees = useAppStore((s) => s.employees);
  const departments = useAppStore((s) => s.departments);
  const records = useAppStore((s) => s.offboardingRecords);
  const settings = useAppStore((s) => s.settings);
  const accounts = useAppStore((s) => s.accounts);
  const session = useAppStore((s) => s.session);
  const startOffboarding = useAppStore((s) => s.startOffboarding);
  const toggleTask = useAppStore((s) => s.toggleOffboardingTask);
  const submitExit = useAppStore((s) => s.submitExitInterview);
  const deactivateAccess = useAppStore((s) => s.deactivateAccess);
  const calculateSettlement = useAppStore((s) => s.calculateSettlement);
  const paySettlement = useAppStore((s) => s.paySettlement);
  const generateLetters = useAppStore((s) => s.generateOffboardingLetters);
  const completeOffboarding = useAppStore((s) => s.completeOffboarding);
  const account = accounts.find((a) => a.id === session?.accountId);
  const canAct = ['super_admin', 'hr_admin'].includes(account?.role || '');

  const [selectedId, setSelectedId] = useState(records.find((r) => r.status !== 'Completed')?.id || records[0]?.id || '');
  const [startOpen, setStartOpen] = useState(false);
  const [startForm, setStartForm] = useState({ employeeId: '', resignationDate: todayISO(), lastWorkingDay: todayISO(), reason: '' });
  const [exitOpen, setExitOpen] = useState(false);
  const [exitForm, setExitForm] = useState({ reasonCategory: 'Better Opportunity', rating: 4, wouldRecommend: true, managerRating: 4, comments: '' });
  const current = records.find((r) => r.id === selectedId) || records[0];
  const empOf = (r: OffboardingRecord) => employees.find((e) => e.id === r.employeeId);

  const submitStart = () => {
    if (!startForm.employeeId || !startForm.reason.trim()) { toast('Select an employee and enter a reason.', 'error'); return; }
    const res = startOffboarding(startForm);
    if (!res.ok) { toast(res.message || 'Could not start offboarding.', 'error'); return; }
    toast(`Offboarding ${res.id} initiated with a clearance checklist.`, 'success');
    setStartOpen(false);
    if (res.id) setSelectedId(res.id);
    setStartForm({ employeeId: '', resignationDate: todayISO(), lastWorkingDay: todayISO(), reason: '' });
  };

  const downloadExperience = (r: OffboardingRecord) => {
    const e = empOf(r); if (!e) return;
    letterPDF({ filename: `experience_letter_${e.id}.pdf`, title: 'Experience Certificate', refNo: `NOVA/HR/EXP/${e.id}`, date: todayISO(), recipientName: fullName(e), recipientLines: [`Employee ID: ${e.id}`, `Designation: ${e.designation}`, `Department: ${departments.find((d) => d.id === e.departmentId)?.name || ''}`], subject: 'To Whomsoever It May Concern', paragraphs: [`This is to certify that ${fullName(e)} was employed with ${settings.companyName} from ${fmtDate(e.joinDate)} to ${fmtDate(r.lastWorkingDay)} as ${e.designation}.`, `During the tenure, ${e.firstName} demonstrated professionalism and contributed meaningfully to the ${departments.find((d) => d.id === e.departmentId)?.name || 'organisation'} team.`, `We wish ${e.firstName} continued success in all future endeavours.`], closing: 'For ' + settings.companyName, signatoryName: 'Priya Sharma', signatoryTitle: 'Head — Human Resources', company: settings.companyName });
    toast('Experience certificate PDF downloaded.', 'success');
  };

  const downloadRelieving = (r: OffboardingRecord) => {
    const e = empOf(r); if (!e) return;
    letterPDF({ filename: `relieving_letter_${e.id}.pdf`, title: 'Relieving Letter', refNo: `NOVA/HR/REL/${r.id}`, date: todayISO(), recipientName: fullName(e), recipientLines: [`Employee ID: ${e.id}`, `Designation: ${e.designation}`], subject: `Relieving from duties effective ${fmtDate(r.lastWorkingDay)}`, paragraphs: [`This is to confirm that ${fullName(e)} has been relieved from the services of ${settings.companyName} at the close of business on ${fmtDate(r.lastWorkingDay)}.`, `All company assets, access credentials and knowledge-transfer obligations have been addressed as per the exit checklist.`, `We confirm there are no dues pending from ${e.firstName} as on the relieving date, subject to final settlement.`], closing: 'For ' + settings.companyName, signatoryName: 'Priya Sharma', signatoryTitle: 'Head — Human Resources', company: settings.companyName });
    toast('Relieving letter PDF downloaded.', 'success');
  };

  const reasons = records.reduce<Record<string, number>>((acc, r) => { acc[r.reason] = (acc[r.reason] || 0) + 1; return acc; }, {});
  const maxReason = Math.max(1, ...Object.values(reasons));

  return (
    <div>
      <PageHeader eyebrow="Hire & grow" title="Offboarding" subtitle="Structured exits with clearance checklists, exit interviews, access deactivation, full-and-final settlement, experience and relieving letters, and alumni tracking."
        actions={canAct ? <Button icon={Plus} onClick={() => setStartOpen(true)}>Start offboarding</Button> : undefined} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Exits in progress" value={records.filter((r) => r.status !== 'Completed').length} icon={UserMinus} hint="Active notice periods" tone="warning" />
        <StatCard label="Completed exits" value={records.filter((r) => r.status === 'Completed').length} icon={CheckCircle2} hint="Marked as alumni" tone="success" />
        <StatCard label="Settlements pending" value={records.filter((r) => r.settlement.status !== 'Paid').length} icon={BadgeIndianRupee} hint="Full & final not yet paid" tone="info" />
        <StatCard label="Exit interviews" value={records.filter((r) => r.exitInterview).length} icon={MessageSquareText} hint={`${records.length ? Math.round(records.filter((r) => r.exitInterview).length / records.length * 100) : 0}% completion rate`} tone="purple" />
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-1">
          {records.map((r) => {
            const e = empOf(r);
            return (
              <button key={r.id} onClick={() => setSelectedId(r.id)} className={cn('w-full rounded-2xl border bg-white p-4 text-left transition', current?.id === r.id ? 'border-brand-300 shadow-md ring-4 ring-brand-50' : 'border-ink-200 hover:border-brand-200')}>
                <div className="flex items-center gap-3"><Avatar employee={e} size="md" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-ink-900">{e ? fullName(e) : r.employeeId}</p><p className="truncate text-[11px] text-ink-500">{e?.designation} · LWD {fmtDate(r.lastWorkingDay)}</p></div><Badge tone={statusTone(r.status)}>{r.status}</Badge></div>
                <div className="mt-2.5 flex items-center justify-between text-[11px] text-ink-500"><span>{r.tasks.filter((t) => t.completed).length}/{r.tasks.length} clearance tasks</span><span>{r.settlement.status === 'Paid' ? 'Settled' : `F&F ${r.settlement.status}`}</span></div>
              </button>
            );
          })}
          {!records.length && <EmptyState icon={UserMinus} title="No exits recorded" description="Start an offboarding when an employee resigns." />}
          <Card className="p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-ink-400">Exit reasons</h3>
            <div className="space-y-2.5">
              {Object.entries(reasons).map(([reason, count], i) => (
                <div key={reason}><div className="mb-1 flex justify-between text-[11px]"><span className="font-medium text-ink-700">{reason}</span><span className="text-ink-500">{count}</span></div><div className="h-1.5 rounded-full bg-ink-100"><div className="h-full rounded-full" style={{ width: `${(count / maxReason) * 100}%`, background: CHART_COLORS[i % CHART_COLORS.length] }} /></div></div>
              ))}
            </div>
          </Card>
        </div>

        {current && (() => {
          const e = empOf(current);
          const done = current.tasks.filter((t) => t.completed).length;
          const set = current.settlement;
          return (
            <div className="space-y-5 xl:col-span-2">
              <Card className="p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-center gap-3.5"><Avatar employee={e} size="lg" /><div><h3 className="font-display text-lg font-bold text-ink-900">{e ? fullName(e) : current.employeeId}</h3><p className="text-xs text-ink-500">{e?.designation} · {departments.find((d) => d.id === e?.departmentId)?.name} · {current.id}</p><p className="mt-1 text-[11px] text-ink-500">Resigned {fmtDate(current.resignationDate)} · last working day {fmtDate(current.lastWorkingDay)}</p></div></div>
                  <div className="flex flex-wrap gap-2"><Badge tone={statusTone(current.status)} dot>{current.status}</Badge><Badge tone={current.accessDeactivated ? 'success' : 'warning'}><KeyRound className="h-3 w-3" /> {current.accessDeactivated ? 'Access revoked' : 'Access active'}</Badge></div>
                </div>
                <div className="mt-4 rounded-xl bg-ink-50 p-3.5 text-xs text-ink-700"><span className="font-bold">Reason: </span>{current.reason}</div>
              </Card>

              <Card className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Exit clearance checklist</h3><span className="text-[11px] text-ink-500">{done} of {current.tasks.length} done</span></div>
                <div className="divide-y divide-ink-100">
                  {current.tasks.map((t) => (
                    <div key={t.id} className="flex items-center gap-3 px-4 py-3">
                      <button onClick={() => { toggleTask(current.id, t.id); toast(t.completed ? `Reopened: ${t.title}` : `Cleared: ${t.title}`, t.completed ? 'info' : 'success'); }} className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold', t.completed ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-ink-300 bg-white hover:border-brand-400')}>{t.completed ? '✓' : ''}</button>
                      <div className="min-w-0 flex-1"><p className={cn('text-xs font-semibold', t.completed ? 'text-ink-400 line-through' : 'text-ink-800')}>{t.title}</p><p className="text-[11px] text-ink-500">{t.category} · owner {t.owner}</p></div>
                      {t.completed ? <Badge tone="success">Done</Badge> : <Badge tone="neutral">Pending</Badge>}
                    </div>
                  ))}
                </div>
              </Card>

              <div className="grid gap-5 md:grid-cols-2">
                <Card className="p-5">
                  <h3 className="mb-1 text-sm font-bold text-ink-900">Exit interview</h3>
                  <p className="mb-3 text-[11px] text-ink-500">Structured feedback used for attrition analytics.</p>
                  {current.exitInterview ? (
                    <div className="space-y-2.5 text-xs">
                      <div className="flex flex-wrap gap-2"><Badge tone="brand">{current.exitInterview.reasonCategory}</Badge><Badge tone="warning">★ {current.exitInterview.rating}/5 overall</Badge><Badge tone="neutral">Manager {current.exitInterview.managerRating}/5</Badge></div>
                      <p className="leading-relaxed text-ink-600">“{current.exitInterview.comments}”</p>
                      <p className="text-[11px] text-ink-400">Would recommend as an employer: {current.exitInterview.wouldRecommend ? 'Yes' : 'No'} · submitted {fmtDate(current.exitInterview.submittedAt)}</p>
                    </div>
                  ) : canAct ? <Button size="sm" icon={MessageSquareText} onClick={() => setExitOpen(true)}>Record exit interview</Button> : <p className="text-xs text-ink-500">Not yet recorded.</p>}
                </Card>

                <Card className="p-5">
                  <div className="flex items-center justify-between"><h3 className="text-sm font-bold text-ink-900">Access & letters</h3><Badge tone={current.lettersGenerated ? 'success' : 'neutral'}>{current.lettersGenerated ? 'Letters ready' : 'Not generated'}</Badge></div>
                  <p className="mt-1 text-[11px] text-ink-500">Revoke system access on or before the last working day. Generate statutory exit letters instantly.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {canAct && <Button size="sm" variant={current.accessDeactivated ? 'secondary' : 'danger'} icon={KeyRound} disabled={current.accessDeactivated} onClick={() => { deactivateAccess(current.id); toast('Login access deactivated and audit-logged.', 'success'); }}>
                      {current.accessDeactivated ? 'Access deactivated' : 'Deactivate access'}</Button>}
                    {canAct && <Button size="sm" variant="secondary" icon={FileSignature} onClick={() => { generateLetters(current.id); toast('Experience and relieving letters generated. Use the buttons below to download.', 'success'); }}>Generate letters</Button>}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" icon={Download} onClick={() => downloadExperience(current)}>Experience certificate</Button>
                    <Button size="sm" variant="secondary" icon={Download} onClick={() => downloadRelieving(current)}>Relieving letter</Button>
                  </div>
                </Card>
              </div>

              <Card className="p-5">
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div><h3 className="text-sm font-bold text-ink-900">Full & final settlement</h3><p className="text-[11px] text-ink-500">Leave encashment, gratuity (after 5 years), pending salary, reimbursements and deductions.</p></div>
                  <Badge tone={set.status === 'Paid' ? 'success' : set.status === 'Calculated' ? 'info' : 'warning'}>{set.status}</Badge>
                </div>
                {set.status === 'Pending' ? (
                  canAct ? <Button icon={BadgeIndianRupee} onClick={() => { calculateSettlement(current.id); toast('Settlement calculated from leave balance, tenure and pending reimbursements.', 'success'); }}>Calculate settlement</Button> : <p className="text-xs text-ink-500">Settlement not calculated yet.</p>
                ) : (
                  <>
                    <div className="overflow-hidden rounded-xl border border-ink-200">
                      <table className="table-base"><tbody>
                        {([['Leave encashment', set.leaveEncashment], ['Gratuity', set.gratuity], ['Notice pay', set.noticePay], ['Pending salary', set.pendingSalary], ['Reimbursements', set.reimbursements], ['Deductions', -set.deductions]] as [string, number][]).map(([label, val]) => (
                          <tr key={label}><td className="text-xs text-ink-600">{label}</td><td className="text-right text-xs font-medium text-ink-800">{val < 0 ? `- ${inr(Math.abs(val))}` : inr(val)}</td></tr>
                        ))}
                        <tr className="bg-ink-900 text-white"><td className="text-xs font-bold">Net payable</td><td className="text-right text-sm font-bold">{inr(set.netPayable)}</td></tr>
                      </tbody></table>
                    </div>
                    {canAct && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {set.status === 'Calculated' && <Button size="sm" icon={BadgeIndianRupee} onClick={() => { paySettlement(current.id); toast('Settlement marked as paid. Notification sent to employee.', 'success'); }}>Mark settlement paid</Button>}
                        <Button size="sm" variant="secondary" onClick={() => { calculateSettlement(current.id); toast('Settlement recalculated with latest data.', 'info'); }}>Recalculate</Button>
                      </div>
                    )}
                  </>
                )}
              </Card>

              {canAct && current.status !== 'Completed' && (
                <Card className="flex flex-col gap-3 border-emerald-200 bg-emerald-50/40 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div><h3 className="text-sm font-bold text-ink-900">Complete offboarding</h3><p className="mt-0.5 text-[11px] text-ink-600">Marks the employee as exited, adds them to the alumni list and closes the record. {done < current.tasks.length ? `${current.tasks.length - done} clearance task(s) are still open.` : 'All clearance tasks are complete.'}</p></div>
                  <Button icon={LogOut} onClick={() => { completeOffboarding(current.id); toast('Offboarding completed. Employee marked as alumnus and rehire-eligible by default.', 'success'); }}>Complete exit</Button>
                </Card>
              )}
              {current.status === 'Completed' && (
                <InfoBanner tone="success" title="Exit completed" icon={CheckCircle2}>This employee is now an alumnus. {current.rehireEligible ? 'Marked rehire-eligible.' : 'Not eligible for rehire.'} Payroll and attendance access is closed.</InfoBanner>
              )}
            </div>
          );
        })()}
      </div>

      <Modal open={startOpen} onClose={() => setStartOpen(false)} title="Start offboarding" description="Creates an exit record with a standard clearance checklist: assets, access, knowledge transfer, exit interview and settlement." size="lg"
        footer={<><Button variant="secondary" onClick={() => setStartOpen(false)}>Cancel</Button><Button icon={UserMinus} onClick={submitStart}>Start offboarding</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Employee" required className="sm:col-span-2"><Select value={startForm.employeeId} onChange={(e) => setStartForm({ ...startForm, employeeId: e.target.value })}><option value="">Select employee</option>{employees.filter((e) => e.status !== 'Terminated' && !records.some((r) => r.employeeId === e.id && r.status !== 'Completed')).map((e) => <option key={e.id} value={e.id}>{fullName(e)} — {e.id} · {e.designation}</option>)}</Select></Field>
          <Field label="Resignation date" required><Input type="date" value={startForm.resignationDate} onChange={(e) => setStartForm({ ...startForm, resignationDate: e.target.value })} /></Field>
          <Field label="Last working day" required><Input type="date" value={startForm.lastWorkingDay} onChange={(e) => setStartForm({ ...startForm, lastWorkingDay: e.target.value })} /></Field>
          <Field label="Reason for exit" required className="sm:col-span-2"><Textarea className="min-h-[70px]" value={startForm.reason} onChange={(e) => setStartForm({ ...startForm, reason: e.target.value })} placeholder="e.g. Better opportunity, relocation, higher studies" /></Field>
        </div>
      </Modal>

      <Modal open={exitOpen} onClose={() => setExitOpen(false)} title="Exit interview" description={current ? `${empOf(current)?.firstName || ''}'s feedback — stored on the exit record and included in attrition analysis.` : ''} size="lg"
        footer={<><Button variant="secondary" onClick={() => setExitOpen(false)}>Cancel</Button><Button icon={MessageSquareText} onClick={() => { if (!current) return; if (!exitForm.comments.trim()) { toast('Add a short summary of the feedback.', 'error'); return; } submitExit(current.id, exitForm); toast('Exit interview recorded.', 'success'); setExitOpen(false); }}>Save interview</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Primary reason"><Select value={exitForm.reasonCategory} onChange={(e) => setExitForm({ ...exitForm, reasonCategory: e.target.value })}>{['Better Opportunity', 'Compensation', 'Career Growth', 'Manager Relationship', 'Work-Life Balance', 'Relocation', 'Higher Studies', 'Personal Reasons', 'Other'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
          <Field label="Would recommend as employer"><Select value={String(exitForm.wouldRecommend)} onChange={(e) => setExitForm({ ...exitForm, wouldRecommend: e.target.value === 'true' })}><option value="true">Yes</option><option value="false">No</option></Select></Field>
          <Field label={`Overall experience: ${exitForm.rating}/5`}><input type="range" min={1} max={5} value={exitForm.rating} onChange={(e) => setExitForm({ ...exitForm, rating: Number(e.target.value) })} className="w-full accent-brand-600" /></Field>
          <Field label={`Manager rating: ${exitForm.managerRating}/5`}><input type="range" min={1} max={5} value={exitForm.managerRating} onChange={(e) => setExitForm({ ...exitForm, managerRating: Number(e.target.value) })} className="w-full accent-brand-600" /></Field>
          <Field label="Feedback summary" required className="sm:col-span-2"><Textarea className="min-h-[90px]" value={exitForm.comments} onChange={(e) => setExitForm({ ...exitForm, comments: e.target.value })} placeholder="What worked well? What should NovaOrbit improve?" /></Field>
        </div>
      </Modal>
    </div>
  );
}
