import { useState } from 'react';
import { Check, HeartPulse, Plus, ShieldCheck, Users, X } from 'lucide-react';
import { useAppStore } from '../store';
import type { BenefitEnrollment } from '../types';
import { Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, Select, StatCard, Tabs, Toggle, toast } from '../components/ui';
import { fmtDate, fullName, inr, todayISO } from '../lib/utils';

export default function Benefits() {
  const plans = useAppStore((s) => s.benefitPlans);
  const enrollments = useAppStore((s) => s.benefitEnrollments);
  const employees = useAppStore((s) => s.employees);
  const accounts = useAppStore((s) => s.accounts);
  const session = useAppStore((s) => s.session);
  const enroll = useAppStore((s) => s.enrollBenefit);
  const waive = useAppStore((s) => s.waiveBenefit);
  const addDependent = useAppStore((s) => s.addDependent);
  const verifyDependent = useAppStore((s) => s.verifyDependent);
  const togglePlan = useAppStore((s) => s.togglePlanEnrollment);
  const account = accounts.find((a) => a.id === session?.accountId);
  const me = employees.find((e) => e.id === account?.employeeId);
  const role = account?.role || 'employee';
  const isHr = ['super_admin', 'hr_admin'].includes(role);
  const isViewer = ['auditor', 'executive'].includes(role);
  const myEnrollments = enrollments.filter((e) => e.employeeId === me?.id);
  const [tab, setTab] = useState('plans');
  const [depFor, setDepFor] = useState<BenefitEnrollment | null>(null);
  const [depForm, setDepForm] = useState({ name: '', relation: 'Spouse', dob: '', documentName: '' });
  const [category, setCategory] = useState('all');
  const planOf = (id: string) => plans.find((p) => p.id === id);
  const monthlyEmployer = myEnrollments.filter((e) => e.status === 'Enrolled').reduce((a, e) => a + (planOf(e.planId)?.employerCostMonthly || 0), 0);
  const monthlyEmployee = myEnrollments.filter((e) => e.status === 'Enrolled').reduce((a, e) => a + (planOf(e.planId)?.employeeCostMonthly || 0), 0);

  const submitDep = () => {
    if (!depFor) return;
    if (!depForm.name.trim() || !depForm.dob) { toast('Enter dependent name and date of birth.', 'error'); return; }
    const res = addDependent(depFor.id, { name: depForm.name.trim(), relation: depForm.relation as 'Spouse' | 'Child' | 'Parent' | 'Other', dob: depForm.dob, documentName: depForm.documentName || 'dependent_proof.pdf' });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) { setDepFor(null); setDepForm({ name: '', relation: 'Spouse', dob: '', documentName: '' }); }
  };

  const shownPlans = plans.filter((p) => category === 'all' || p.category === category);

  return (
    <div>
      <PageHeader eyebrow="Time & pay" title="Benefits & insurance" subtitle="Health, life, dental, vision, retirement and wellness plans with enrolment, dependent management, employer contributions and HR verification." />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="My active plans" value={myEnrollments.filter((e) => e.status === 'Enrolled').length} icon={HeartPulse} hint={`${myEnrollments.filter((e) => e.status === 'Pending').length} pending verification`} tone="brand" />
        <StatCard label="Employer contribution" value={`${inr(monthlyEmployer)}/mo`} icon={ShieldCheck} hint="Paid fully by NovaOrbit" tone="success" />
        <StatCard label="My share" value={`${inr(monthlyEmployee)}/mo`} icon={Users} hint="Salary deductions" tone="purple" />
        <StatCard label="Plans available" value={plans.length} icon={HeartPulse} hint={`${plans.filter((p) => p.enrollmentOpen).length} open for enrolment`} tone="info" />
      </div>

      <Tabs className="mb-5" active={tab} onChange={setTab} tabs={[{ id: 'plans', label: 'Plan catalog' }, { id: 'mine', label: 'My benefits & dependents' }, ...(isHr || isViewer ? [{ id: 'admin', label: 'All enrolments' }] : [])]} />

      {tab === 'plans' && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {['all', 'Health', 'Life', 'Dental', 'Vision', 'Retirement', 'Wellness'].map((c) => <button key={c} onClick={() => setCategory(c)} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${category === c ? 'bg-ink-900 text-white' : 'bg-white text-ink-600 ring-1 ring-ink-200 hover:bg-ink-50'}`}>{c === 'all' ? 'All plans' : c}</button>)}
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shownPlans.map((p) => {
              const mine = myEnrollments.find((e) => e.planId === p.id);
              const active = mine?.status === 'Enrolled';
              return (
                <Card key={p.id} className="flex flex-col p-5">
                  <div className="flex items-start justify-between gap-2"><div><Badge tone="brand">{p.category}</Badge><h3 className="mt-2 font-display text-base font-bold text-ink-900">{p.name}</h3><p className="text-[11px] text-ink-500">{p.provider}</p></div>{p.enrollmentOpen ? <Badge tone="success">Open</Badge> : <Badge tone="neutral">Window closed</Badge>}</div>
                  <p className="mt-3 text-xs leading-relaxed text-ink-600">{p.description}</p>
                  <dl className="mt-4 space-y-2 text-[11px]"><div className="flex justify-between gap-3"><dt className="text-ink-400">Coverage</dt><dd className="text-right font-medium text-ink-700">{p.coverage}</dd></div><div className="flex justify-between gap-3"><dt className="text-ink-400">Eligibility</dt><dd className="text-right font-medium text-ink-700">{p.eligibility}</dd></div></dl>
                  <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-ink-50 p-3 text-center"><div><p className="text-[10px] text-ink-400">Employer pays</p><p className="text-sm font-bold text-emerald-700">{inr(p.employerCostMonthly)}/mo</p></div><div><p className="text-[10px] text-ink-400">Employee pays</p><p className="text-sm font-bold text-ink-900">{inr(p.employeeCostMonthly)}/mo</p></div></div>
                  {isHr && <div className="mt-3"><Toggle checked={p.enrollmentOpen} onChange={() => { togglePlan(p.id); toast(p.enrollmentOpen ? `${p.name} enrolment window closed.` : `${p.name} enrolment window opened.`, 'info'); }} label="Enrolment window open" /></div>}
                  <div className="mt-auto pt-4">
                    {active ? (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-700"><span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5" /> Enrolled</span><button className="text-[11px] font-semibold text-ink-500 underline hover:text-rose-600" onClick={() => { if (mine) { waive(mine.id); toast(`${p.name} waived. You can re-enrol during the next window.`, 'info'); } }}>Waive</button></div>
                    ) : mine?.status === 'Waived' ? (
                      p.enrollmentOpen ? <Button size="sm" className="w-full" onClick={() => { const r = enroll(p.id); toast(r.message, r.ok ? 'success' : 'error'); }}>Re-enrol</Button> : <p className="rounded-xl bg-ink-50 px-3 py-2.5 text-center text-xs text-ink-500">Waived — enrolment window closed</p>
                    ) : (
                      <Button size="sm" className="w-full" disabled={!p.enrollmentOpen || isViewer} onClick={() => { const r = enroll(p.id); toast(r.message, r.ok ? 'success' : 'error'); }}>{p.enrollmentOpen ? 'Enrol now' : 'Enrolment closed'}</Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {tab === 'mine' && (
        <div className="space-y-5">
          {!myEnrollments.length ? <EmptyState icon={HeartPulse} title="You have not enrolled in any benefits yet" description="Browse the plan catalog and enrol in plans that are open." action={<Button size="sm" onClick={() => setTab('plans')}>Browse plans</Button>} /> : (
            myEnrollments.map((e) => {
              const p = planOf(e.planId);
              return (
                <Card key={e.id} className="overflow-hidden">
                  <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
                    <div><div className="flex flex-wrap items-center gap-2"><h3 className="font-display text-base font-bold text-ink-900">{p?.name}</h3><Badge tone={e.status === 'Enrolled' ? 'success' : e.status === 'Pending' ? 'warning' : e.status === 'Waived' ? 'neutral' : 'danger'}>{e.status}</Badge></div><p className="mt-1 text-xs text-ink-500">{p?.provider} · {p?.coverage} · your share {inr(p?.employeeCostMonthly || 0)}/mo</p><p className="mt-1 text-[11px] text-ink-400">Enrolled {fmtDate(e.enrolledAt)}{e.lifeEvent ? ` · life event: ${e.lifeEvent}` : ''}</p></div>
                    <div className="flex flex-wrap gap-2">{e.status === 'Enrolled' && <Button size="sm" variant="secondary" icon={Plus} onClick={() => { setDepFor(e); setDepForm({ name: '', relation: 'Spouse', dob: '', documentName: '' }); }}>Add dependent</Button>}{e.status === 'Enrolled' && <Button size="sm" variant="ghost" onClick={() => { waive(e.id); toast(`${p?.name} waived.`, 'info'); }}>Waive</Button>}</div>
                  </div>
                  <div className="border-t border-ink-100 bg-ink-50/40 px-5 py-4">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-ink-400">Dependents ({e.dependents.length})</p>
                    {!e.dependents.length ? <p className="text-xs text-ink-500">No dependents added. Add your spouse, children or parents to extend coverage.{e.status === 'Pending' ? ' HR verifies dependents before the plan activates.' : ''}</p> : (
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {e.dependents.map((d) => (
                          <div key={d.id} className="flex items-center justify-between gap-2 rounded-xl border border-ink-200 bg-white px-3.5 py-2.5">
                            <div><p className="text-xs font-bold text-ink-800">{d.name} <span className="font-medium text-ink-500">· {d.relation}</span></p><p className="text-[11px] text-ink-500">DOB {fmtDate(d.dob)}{d.documentName ? ` · ${d.documentName}` : ''}</p></div>
                            <div className="flex items-center gap-2">{d.verified ? <Badge tone="success"><ShieldCheck className="h-3 w-3" /> Verified</Badge> : isHr ? <Button size="xs" onClick={() => { verifyDependent(e.id, d.id); toast(`${d.name} verified and plan activated.`, 'success'); }}>Verify</Button> : <Badge tone="warning">Pending HR</Badge>}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>
              );
            })
          )}
          {myEnrollments.length > 0 && <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-bold text-ink-900">Life events & open enrolment</h3><p className="mt-0.5 text-xs text-ink-500">Marriage, childbirth, adoption or a change in employment status lets you change benefits outside the annual window. Contact HR to record a life event.</p></div><Button size="sm" variant="secondary" onClick={() => (window.location.hash = '#/helpdesk')}>Raise HR request</Button></Card>}
        </div>
      )}

      {tab === 'admin' && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 p-4"><div><h3 className="text-sm font-bold text-ink-900">All benefit enrolments</h3><p className="text-[11px] text-ink-500">HR verifies dependent documents; once all dependents are verified the enrolment becomes active and payroll deductions begin.</p></div><Badge tone="neutral">{enrollments.length} records</Badge></div>
          {!enrollments.length ? <EmptyState icon={HeartPulse} title="No enrolments yet" description="Employee enrolments will appear here." /> : (
            <div className="overflow-x-auto"><table className="table-base min-w-[860px]"><thead><tr><th>Employee</th><th>Plan</th><th>Status</th><th>Enrolled on</th><th>Dependents</th><th className="text-right">Actions</th></tr></thead><tbody>
              {enrollments.map((e) => { const emp = employees.find((x) => x.id === e.employeeId); const p = planOf(e.planId); return (
                <tr key={e.id}><td className="text-xs font-semibold text-ink-800">{emp ? fullName(emp) : e.employeeId}<p className="text-[10px] font-normal text-ink-500">{e.employeeId}</p></td><td><p className="text-xs font-medium text-ink-800">{p?.name}</p><p className="text-[10px] text-ink-500">{p?.category} · {inr(p?.employerCostMonthly || 0)}/mo employer</p></td><td><Badge tone={e.status === 'Enrolled' ? 'success' : e.status === 'Pending' ? 'warning' : e.status === 'Waived' ? 'neutral' : 'danger'}>{e.status}</Badge></td><td className="text-xs text-ink-500">{fmtDate(e.enrolledAt)}</td><td className="text-xs">{e.dependents.length ? <div className="flex flex-wrap gap-1">{e.dependents.map((d) => <span key={d.id} className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${d.verified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{d.name}{d.verified ? ' ✓' : ' …'}</span>)}</div> : <span className="text-ink-400">—</span>}</td>
                  <td className="text-right">{isHr && e.dependents.some((d) => !d.verified) ? <div className="flex flex-wrap justify-end gap-1">{e.dependents.filter((d) => !d.verified).map((d) => <Button key={d.id} size="xs" onClick={() => { verifyDependent(e.id, d.id); toast(`${d.name} verified.`, 'success'); }}>Verify {d.name.split(' ')[0]}</Button>)}</div> : <span className="text-[11px] text-ink-400">{e.dependents.length ? 'All verified' : '—'}</span>}</td></tr>
              ); })}
            </tbody></table></div>
          )}
        </Card>
      )}

      <Modal open={!!depFor} onClose={() => setDepFor(null)} title="Add dependent" description="Dependents are verified by HR against the documents you provide before coverage starts." size="md" footer={<><Button variant="secondary" onClick={() => setDepFor(null)}>Cancel</Button><Button icon={Plus} onClick={submitDep}>Add dependent</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required className="sm:col-span-2"><Input value={depForm.name} onChange={(e) => setDepForm({ ...depForm, name: e.target.value })} placeholder="e.g. Anjali Nair" /></Field>
          <Field label="Relationship" required><Select value={depForm.relation} onChange={(e) => setDepForm({ ...depForm, relation: e.target.value })}>{['Spouse', 'Child', 'Parent', 'Other'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
          <Field label="Date of birth" required><Input type="date" value={depForm.dob} onChange={(e) => setDepForm({ ...depForm, dob: e.target.value })} /></Field>
          <Field label="Proof document" className="sm:col-span-2" hint="Simulated upload — the file name is stored on the dependent record."><Input value={depForm.documentName} onChange={(e) => setDepForm({ ...depForm, documentName: e.target.value })} placeholder="e.g. marriage_certificate.pdf" /></Field>
        </div>
        <InfoBanner tone="info" className="mt-4" icon={ShieldCheck}>Adding a dependent to a Pending plan keeps it Pending until HR verifies every dependent.</InfoBanner>
      </Modal>
    </div>
  );
}

