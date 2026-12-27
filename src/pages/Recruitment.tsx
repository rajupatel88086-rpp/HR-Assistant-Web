import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Briefcase, CalendarClock, Check, ChevronRight, Download, FileText, Globe2, Kanban, Mail, Plus, Send, Star, Users, X } from 'lucide-react';
import { useAppStore } from '../store';
import type { Candidate, Interview, Offer, Requisition } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, SearchInput, Select, StatCard, Tabs, Textarea, toast } from '../components/ui';
import { letterPDF } from '../lib/exports';
import { cn, fmtDate, fullName, inr, todayISO } from '../lib/utils';

const REQ_TONE: Record<Requisition['status'], 'neutral' | 'warning' | 'info' | 'success' | 'danger'> = { Draft: 'neutral', 'Pending Approval': 'warning', Approved: 'info', Open: 'success', 'On Hold': 'danger', Closed: 'neutral' };
const OFFER_TONE: Record<Offer['status'], 'neutral' | 'warning' | 'info' | 'success' | 'danger'> = { Draft: 'neutral', 'Pending Approval': 'warning', Approved: 'info', Sent: 'info', Accepted: 'success', Declined: 'danger', Expired: 'neutral' };
const STAGE_COLORS = ['#6366f1', '#0ea5e9', '#8b5cf6', '#f59e0b', '#10b981', '#14b8a6'];
const CHANNELS: { key: keyof Requisition['published']; label: string }[] = [{ key: 'careerPage', label: 'Career page' }, { key: 'linkedin', label: 'LinkedIn' }, { key: 'naukri', label: 'Naukri' }, { key: 'indeed', label: 'Indeed' }];
const SOURCES: Candidate['source'][] = ['LinkedIn', 'Naukri', 'Indeed', 'Referral', 'Career Page', 'Agency'];
const PANEL_SKILLS = ['Technical depth', 'Communication', 'Problem solving', 'Culture add'];

export default function Recruitment() {
  const [params, setParams] = useSearchParams();
  const store = useAppStore();
  const { requisitions, candidates, interviews, scorecards, offers, employees, departments, locations, recruitmentStages } = store;
  const account = store.accounts.find((a) => a.id === store.session?.accountId);
  const me = employees.find((e) => e.id === account?.employeeId);
  const role = account?.role || 'employee';
  const canManage = ['super_admin', 'hr_admin', 'recruiter', 'manager'].includes(role);
  const isViewer = ['auditor', 'executive'].includes(role);
  const canApproveOffer = ['super_admin', 'hr_admin', 'executive'].includes(role);

  const [tab, setTab] = useState(params.get('tab') || 'requisitions');
  const changeTab = (t: string) => { setTab(t); setParams(t === 'requisitions' ? {} : { tab: t }, { replace: true }); };
  const [search, setSearch] = useState('');
  const [candId, setCandId] = useState<string | null>(params.get('candidate'));
  const [candPanel, setCandPanel] = useState<'none' | 'note' | 'schedule' | 'scorecard' | 'offer'>('none');
  const [noteText, setNoteText] = useState('');
  const [reqOpen, setReqOpen] = useState(false);
  const [reqEdit, setReqEdit] = useState<Requisition | null>(null);
  const [reqForm, setReqForm] = useState({ title: '', departmentId: departments[0]?.id || '', locationId: locations[0]?.id || '', employmentType: 'Full-time' as Requisition['employmentType'], openings: 1, budgetAnnual: 1500000, hiringManagerId: '', recruiterId: '', priority: 'Medium' as Requisition['priority'], targetDate: todayISO(), description: '', requirements: '' });
  const [candOpen, setCandOpen] = useState(false);
  const [candForm, setCandForm] = useState({ name: '', email: '', phone: '', requisitionId: '', source: 'LinkedIn' as Candidate['source'], currentCompany: '', experienceYears: 3, expectedCtc: 1200000, noticePeriodDays: 30, currentLocation: 'Bengaluru', skills: '', resumeFile: '' });
  const [ivOpen, setIvOpen] = useState(false);
  const [ivForm, setIvForm] = useState({ candidateId: '', round: 'Technical Round 1', date: '', time: '10:00', durationMins: 60, mode: 'Video' as Interview['mode'], link: '', panelIds: [] as string[] });
  const [scOpen, setScOpen] = useState(false);
  const [scForm, setScForm] = useState({ candidateId: '', interviewId: '', ratings: [3, 3, 3, 3], strengths: '', concerns: '', recommendation: 'Yes' as 'Strong Yes' | 'Yes' | 'No' | 'Strong No' });
  const [offerForm, setOfferForm] = useState({ designation: '', ctcAnnual: 1200000, joiningDate: todayISO(), expiresOn: todayISO() });
  const [msgOpen, setMsgOpen] = useState(false);
  const [msgForm, setMsgForm] = useState({ template: 'Interview invite', subject: '', body: '', ids: [] as string[] });
  const [moveStage, setMoveStage] = useState('');
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    const t = params.get('tab'); if (t) setTab(t);
    const c = params.get('candidate'); if (c) setCandId(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const deptName = (id: string) => departments.find((d) => d.id === id)?.name || id;
  const empName = (id: string) => { const e = employees.find((x) => x.id === id); return e ? fullName(e) : id; };
  const cand = candidates.find((c) => c.id === candId) || null;
  const reqOf = (id: string) => requisitions.find((r) => r.id === id);
  const offerOfCand = (id: string) => offers.find((o) => o.candidateId === id);
  const candidatesForReq = (id: string) => candidates.filter((c) => c.requisitionId === id);
  const openReqs = requisitions.filter((r) => ['Open', 'Approved'].includes(r.status));

  useEffect(() => {
    if (cand) {
      setOfferForm({ designation: reqOf(cand.requisitionId)?.title || cand.currentCompany || '', ctcAnnual: cand.expectedCtc, joiningDate: todayISO(), expiresOn: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) });
      setMoveStage(cand.stage); setCandPanel('none'); setNoteText(''); setRejectReason('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candId]);

  const openReqModal = (r?: Requisition) => {
    if (r) { setReqEdit(r); setReqForm({ title: r.title, departmentId: r.departmentId, locationId: r.locationId, employmentType: r.employmentType, openings: r.openings, budgetAnnual: r.budgetAnnual, hiringManagerId: r.hiringManagerId, recruiterId: r.recruiterId, priority: r.priority, targetDate: r.targetDate, description: r.description, requirements: r.requirements.join('\n') }); }
    else {
      const mgr = employees.find((e) => e.isManager && e.id !== me?.id);
      setReqEdit(null); setReqForm({ title: '', departmentId: departments[0]?.id || '', locationId: locations[0]?.id || '', employmentType: 'Full-time', openings: 1, budgetAnnual: 1500000, hiringManagerId: role === 'manager' ? me?.id || '' : mgr?.id || '', recruiterId: '', priority: 'Medium', targetDate: new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10), description: '', requirements: '' });
    }
    setReqOpen(true);
  };
  const saveReq = () => {
    if (!reqForm.title.trim() || !reqForm.hiringManagerId) { toast('Enter a job title and choose a hiring manager.', 'error'); return; }
    const reqs = reqForm.requirements.split('\n').map((r) => r.trim()).filter(Boolean);
    const res = store.saveRequisition({ ...reqForm, id: reqEdit?.id, requirements: reqs.length ? reqs : ['Relevant experience in a similar role'], budgetAnnual: Number(reqForm.budgetAnnual) || 1000000, openings: Math.max(1, Number(reqForm.openings) || 1) });
    toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) setReqOpen(false);
  };
  const addCandidate = () => {
    if (!candForm.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candForm.email) || !candForm.requisitionId) { toast('Name, valid email and requisition are required.', 'error'); return; }
    const res = store.addCandidate({ name: candForm.name.trim(), email: candForm.email.trim(), phone: candForm.phone || '+91 90000 00000', requisitionId: candForm.requisitionId, source: candForm.source, currentCompany: candForm.currentCompany || '—', experienceYears: Number(candForm.experienceYears) || 0, expectedCtc: Number(candForm.expectedCtc) || 0, noticePeriodDays: Number(candForm.noticePeriodDays) || 30, currentLocation: candForm.currentLocation || '—', skills: candForm.skills.split(',').map((s) => s.trim()).filter(Boolean), resumeName: candForm.resumeFile || `${candForm.name.trim().replace(/\s+/g, '_')}_resume.pdf`, parsed: !!candForm.resumeFile });
    toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) { setCandOpen(false); if (res.id) { setCandId(res.id); } setCandForm({ ...candForm, name: '', email: '', phone: '', skills: '', resumeFile: '', currentCompany: '' }); }
  };
  const submitMove = () => {
    if (!cand) return;
    if (moveStage === 'Rejected' || (moveStage !== cand.stage && !recruitmentStages.includes(moveStage))) { toast('Choose a valid pipeline stage.', 'error'); return; }
    store.moveCandidate(cand.id, moveStage, moveStage === 'Rejected' ? rejectReason || 'Not selected' : undefined);
    toast(`Candidate moved to ${moveStage}.${moveStage === 'Rejected' ? ' Rejection email simulated to candidate.' : ''}`, 'success');
  };
  const scheduleIv = () => {
    if (!ivForm.candidateId || !ivForm.date || !ivForm.panelIds.length) { toast('Select candidate, date/time and at least one interviewer.', 'error'); return; }
    const res = store.scheduleInterview({ candidateId: ivForm.candidateId, round: ivForm.round || 'Interview', dateTime: `${ivForm.date}T${ivForm.time || '10:00'}`, durationMins: Number(ivForm.durationMins) || 60, mode: ivForm.mode, meetingLink: ivForm.link || undefined, panelIds: ivForm.panelIds });
    toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) { setIvOpen(false); setIvForm({ ...ivForm, date: '', round: 'Technical Round 1', panelIds: [] }); }
  };
  const submitSc = () => {
    if (!scForm.candidateId) { toast('Select a candidate.', 'error'); return; }
    if (!scForm.strengths.trim() || !scForm.concerns.trim()) { toast('Add strengths and concerns.', 'error'); return; }
    const competencies: Record<string, number> = {}; PANEL_SKILLS.forEach((k, i) => { competencies[k] = scForm.ratings[i]; });
    const res = store.submitScorecard({ candidateId: scForm.candidateId, interviewId: scForm.interviewId || undefined, competencies, strengths: scForm.strengths, concerns: scForm.concerns, recommendation: scForm.recommendation });
    toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) setScOpen(false);
  };
  const createOffer = () => {
    if (!cand) return;
    if (!offerForm.designation.trim() || !Number(offerForm.ctcAnnual)) { toast('Designation and CTC are required.', 'error'); return; }
    const res = store.createOffer({ candidateId: cand.id, designation: offerForm.designation.trim(), ctcAnnual: Number(offerForm.ctcAnnual), joiningDate: offerForm.joiningDate, expiresOn: offerForm.expiresOn });
    toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) { setCandPanel('none'); changeTab('offers'); setCandId(null); }
  };
  const respondOffer = (o: Offer, accepted: boolean) => {
    const res = store.respondOffer(o.id, accepted);
    toast(res.message || (accepted ? 'Offer accepted. You can now convert the candidate to an employee.' : 'Offer declined.'), res.ok ? 'success' : 'error');
  };
  const convertOffer = (o: Offer) => {
    const res = store.convertOfferToEmployee(o.id);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok && res.employeeId) { setCandId(null); }
  };
  const offerPdf = (o: Offer) => {
    const c = candidates.find((x) => x.id === o.candidateId); const r = reqOf(o.requisitionId);
    letterPDF({ filename: `offer_${o.id}_${c?.name.replace(/\s+/g, '_') || 'candidate'}.pdf`, title: 'Offer of Employment', refNo: `NOVA/TA/${o.id}`, date: o.createdOn, recipientName: c?.name || 'Candidate', recipientLines: [c?.email || '', c?.currentLocation || ''], subject: `Offer for the position of ${o.designation}`, paragraphs: [`Dear ${c?.name?.split(' ')[0] || 'Candidate'},`, `We are delighted to offer you the position of ${o.designation} in the ${r ? deptName(r.departmentId) : 'NovaOrbit'} team at ${store.settings.companyName}, based at ${r ? locations.find((l) => l.id === r.locationId)?.name || 'our office' : 'our office'}.`, `Your annual cost to company will be ${inr(o.ctcAnnual)}, inclusive of all allowances and statutory contributions as per the enclosed salary structure. Your proposed date of joining is ${fmtDate(o.joiningDate)}.`, `This offer is valid until ${fmtDate(o.expiresOn)} and is subject to successful completion of background verification and submission of documents. Please confirm your acceptance in writing.`, `We look forward to welcoming you to the team.`], closing: `For ${store.settings.companyName}`, signatoryName: 'Priya Sharma', signatoryTitle: 'Head — Human Resources', company: store.settings.companyName });
    toast('Offer letter PDF downloaded.', 'success');
  };

  const pipelineCandidates = candidates.filter((c) => {
    const q = search.trim().toLowerCase(); if (!q) return true;
    const r = reqOf(c.requisitionId);
    return `${c.name} ${c.email} ${c.source} ${c.currentCompany} ${c.skills.join(' ')} ${r?.title || ''}`.toLowerCase().includes(q);
  });

  return (
    <div>
      <PageHeader eyebrow="Hire & grow" title="Recruitment (ATS)" subtitle="Requisitions with multi-step approval, job board publishing, a drag-free kanban pipeline, interview scheduling, structured scorecards, offers with approval and one-click conversion to employee."
        actions={<div className="flex flex-wrap gap-2">{canManage && <><Button variant="secondary" icon={Mail} onClick={() => { setMsgForm({ template: 'Interview invite', subject: 'Next steps with NovaOrbit Technologies', body: 'Hi {{candidate_name}},\n\nThank you for your interest in {{role}} at NovaOrbit. We would like to move forward with the next step in your application.\n\nOur team will share the schedule shortly. Please reply if you have any questions.\n\nBest regards,\nTalent Acquisition, NovaOrbit Technologies', ids: [] }); setMsgOpen(true); }}>Bulk message</Button><Button icon={Plus} onClick={() => { setCandOpen(true); setCandForm({ name: '', email: '', phone: '', requisitionId: openReqs[0]?.id || '', source: 'LinkedIn', currentCompany: '', experienceYears: 3, expectedCtc: 1200000, noticePeriodDays: 30, currentLocation: 'Bengaluru', skills: '', resumeFile: '' }); }}>Add candidate</Button></>}</div>} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Open requisitions" value={openReqs.length} icon={Briefcase} hint={`${requisitions.filter((r) => r.status === 'Pending Approval').length} awaiting approval`} tone="brand" />
        <StatCard label="Active candidates" value={candidates.filter((c) => !['Hired', 'Rejected'].includes(c.stage)).length} icon={Users} hint={`${candidates.length} total in ATS`} tone="info" />
        <StatCard label="Interviews scheduled" value={interviews.filter((i) => i.status === 'Scheduled').length} icon={CalendarClock} hint={`${interviews.filter((i) => i.status === 'Completed').length} completed`} tone="purple" />
        <StatCard label="Offers in flight" value={offers.filter((o) => ['Draft', 'Pending Approval', 'Approved', 'Sent'].includes(o.status)).length} icon={FileText} hint={`${offers.filter((o) => o.status === 'Accepted').length} accepted · ${offers.filter((o) => o.status === 'Declined').length} declined`} tone="success" />
      </div>

      <Tabs className="mb-5" active={tab} onChange={changeTab} tabs={[{ id: 'requisitions', label: `Requisitions (${requisitions.length})` }, { id: 'pipeline', label: 'Pipeline' }, { id: 'interviews', label: 'Interviews' }, { id: 'offers', label: `Offers (${offers.length})` }, { id: 'careers', label: 'Careers page' }]} />

      {tab === 'requisitions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-ink-500">New requisitions route through Hiring Manager → Finance → HR Admin → Executive. Each step is visible below; eligible approvers act with one click.</p>{canManage && <Button size="sm" icon={Plus} onClick={() => openReqModal()}>New requisition</Button>}</div>
          {!requisitions.length ? <EmptyState icon={Briefcase} title="No requisitions yet" description="Create a requisition to start hiring." /> : requisitions.slice().sort((a, b) => b.createdOn.localeCompare(a.createdOn)).map((r) => {
            const nextStep = r.approvalChain.find((s) => s.status === 'Pending');
            const candCount = candidatesForReq(r.id).length; const hired = candidatesForReq(r.id).filter((c) => c.stage === 'Hired').length;
            return (
              <Card key={r.id} className="p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><Badge tone={REQ_TONE[r.status]} dot>{r.status}</Badge><Badge tone={r.priority === 'Urgent' ? 'danger' : r.priority === 'High' ? 'warning' : 'neutral'}>{r.priority} priority</Badge><span className="text-[10px] font-semibold text-ink-400">{r.id} · created {fmtDate(r.createdOn)}</span></div>
                    <h3 className="mt-2 font-display text-lg font-bold text-ink-900">{r.title}</h3>
                    <p className="mt-0.5 text-xs text-ink-500">{deptName(r.departmentId)} · {locations.find((l) => l.id === r.locationId)?.name} · {r.employmentType} · {r.openings} opening{r.openings === 1 ? '' : 's'} · budget {inr(r.budgetAnnual)}</p>
                    <p className="mt-2 max-w-3xl text-xs leading-relaxed text-ink-600">{r.description}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5">{r.requirements.slice(0, 4).map((x) => <span key={x} className="rounded-md bg-ink-100 px-1.5 py-0.5 text-[10px] font-medium text-ink-600">{x}</span>)}</div>
                    <p className="mt-3 text-[11px] text-ink-500">Hiring manager {empName(r.hiringManagerId)} · recruiter {r.recruiterId ? empName(r.recruiterId) : 'Unassigned'} · target {fmtDate(r.targetDate)} · <b className="text-ink-700">{candCount} candidate{candCount === 1 ? '' : 's'}</b> · {hired} hired</p>
                    <div className="mt-3 rounded-xl border border-ink-200 p-3">
                      <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-ink-400">Approval chain</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {r.approvalChain.map((s, i) => (
                          <span key={i} className="inline-flex items-center gap-1.5">{i > 0 && <ChevronRight className="h-3.5 w-3.5 text-ink-300" />}<span className={cn('inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px]', s.status === 'Approved' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : s.status === 'Rejected' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-amber-200 bg-amber-50 text-amber-800')}>{s.status === 'Approved' ? <Check className="h-3 w-3" /> : s.status === 'Rejected' ? <X className="h-3 w-3" /> : null}<b>{s.role}</b> · {empName(s.approverId)} · {s.status}</span></span>
                        ))}
                      </div>
                      {r.status === 'Pending Approval' && nextStep && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {(() => { const allowed = role === 'super_admin' || (nextStep.role === 'Hiring Manager' && (r.hiringManagerId === me?.id || role === 'hr_admin' || role === 'recruiter')) || (nextStep.role === 'Finance' && ['payroll_officer', 'hr_admin', 'recruiter'].includes(role)) || (nextStep.role === 'HR Admin' && ['hr_admin', 'recruiter'].includes(role)) || (nextStep.role === 'Executive' && ['executive', 'hr_admin'].includes(role)); return allowed && !isViewer ? <><span className="text-[11px] font-semibold text-ink-600">Your action as {nextStep.role}:</span><Button size="xs" icon={Check} onClick={() => { const res = store.approveRequisitionStep(r.id, 'Approved'); toast(res.message, res.ok ? 'success' : 'error'); }}>Approve step</Button><Button size="xs" variant="secondary" icon={X} onClick={() => { const res = store.approveRequisitionStep(r.id, 'Rejected'); toast(res.message, res.ok ? 'success' : 'error'); }}>Reject</Button></> : <span className="text-[11px] text-ink-500">Waiting for {nextStep.role} ({empName(nextStep.approverId)}) to act. Sign in as that role or use Super Admin to approve.</span>; })()}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col gap-3 lg:w-[250px]">
                    {canManage && !isViewer && (
                      <div className="flex flex-wrap gap-2">
                        {(r.status === 'Draft' || r.status === 'Pending Approval') && <Button size="xs" variant="secondary" onClick={() => openReqModal(r)}>Edit</Button>}
                        {r.status === 'Approved' && <Button size="xs" onClick={() => { store.setRequisitionStatus(r.id, 'Open'); toast('Requisition opened for hiring. Add candidates to the pipeline.', 'success'); }}>Open role</Button>}
                        {r.status === 'Open' && <><Button size="xs" variant="secondary" onClick={() => { store.setRequisitionStatus(r.id, 'On Hold'); toast('Requisition put on hold.', 'info'); }}>Put on hold</Button><Button size="xs" variant="ghost" onClick={() => { store.setRequisitionStatus(r.id, 'Closed'); toast('Requisition closed.', 'info'); }}>Close role</Button></>}
                        {r.status === 'On Hold' && <Button size="xs" onClick={() => { store.setRequisitionStatus(r.id, 'Open'); toast('Requisition reopened.', 'success'); }}>Reopen</Button>}
                      </div>
                    )}
                    {r.status === 'Open' && (
                      <div className="rounded-xl bg-ink-50/70 p-3">
                        <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-ink-400">Publishing channels</p>
                        <div className="grid grid-cols-2 gap-1.5">{CHANNELS.map((ch) => { const on = r.published[ch.key]; return <button key={ch.key} disabled={!canManage || isViewer} onClick={() => { store.togglePublishing(r.id, ch.key); toast(`${ch.label} ${on ? 'unpublished' : 'published'} for ${r.title} (simulated).`, 'info'); }} className={cn('flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition disabled:opacity-60', on ? 'border-brand-300 bg-white text-brand-700' : 'border-transparent bg-white/60 text-ink-400 hover:border-ink-200')}><span className={cn('h-1.5 w-1.5 rounded-full', on ? 'bg-emerald-500' : 'bg-ink-300')} />{ch.label}</button>; })}</div>
                      </div>
                    )}
                    {candCount > 0 && <Button size="xs" variant="ghost" onClick={() => { setSearch(''); changeTab('pipeline'); }}>View pipeline ({candCount})</Button>}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {tab === 'pipeline' && (
        <div>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><SearchInput value={search} onChange={setSearch} placeholder="Search candidates, skills, companies, roles..." className="sm:max-w-sm" /><span className="text-[11px] text-ink-500">Click a card to open details. Move candidates forward as they progress.</span></div>
          <div className="flex gap-4 overflow-x-auto pb-3">
            {recruitmentStages.map((stage, i) => {
              const col = pipelineCandidates.filter((c) => c.stage === stage);
              return (
                <div key={stage} className="flex w-[270px] shrink-0 flex-col rounded-2xl border border-ink-200/70 bg-ink-50/50">
                  <div className="flex items-center justify-between gap-2 px-3.5 py-3"><div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: STAGE_COLORS[i % STAGE_COLORS.length] }} /><h3 className="text-xs font-bold text-ink-800">{stage}</h3><span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-bold text-ink-500 ring-1 ring-ink-200">{col.length}</span></div><Kanban className="h-3.5 w-3.5 text-ink-300" /></div>
                  <div className="flex-1 space-y-2.5 px-2.5 pb-3">
                    {col.map((c) => { const r = reqOf(c.requisitionId); return (
                      <button key={c.id} onClick={() => { setCandId(c.id); setCandPanel('none'); }} className="w-full rounded-xl border border-ink-200 bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md">
                        <div className="flex items-start justify-between gap-2"><p className="text-xs font-bold text-ink-900">{c.name}</p><span className="shrink-0 text-[10px] font-bold text-amber-500">★ {c.rating || '—'}</span></div>
                        <p className="mt-0.5 truncate text-[11px] text-ink-500">{r?.title || c.requisitionId}</p>
                        <p className="mt-1.5 truncate text-[11px] text-ink-600">{c.experienceYears} yrs · {c.currentCompany}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5"><Badge tone="neutral">{c.source}</Badge>{offerOfCand(c.id) && <Badge tone="success">Offer</Badge>}{!c.parsed && <Badge tone="purple">Resume</Badge>}<span className="ml-auto text-[10px] text-ink-400">Exp {inr(c.expectedCtc)}</span></div>
                      </button>
                    ); })}
                    {!col.length && <p className="rounded-xl border border-dashed border-ink-200 px-3 py-4 text-center text-[11px] text-ink-400">No candidates</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'interviews' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-ink-500">Structured interviews with panel assignments and calendar sync simulation. Submit scorecards to build a consensus view.</p>{canManage && <div className="flex gap-2"><Button size="sm" variant="secondary" icon={Star} onClick={() => { setScForm({ candidateId: '', interviewId: '', ratings: [3, 3, 3, 3], strengths: '', concerns: '', recommendation: 'Yes' }); setScOpen(true); }}>Submit scorecard</Button><Button size="sm" icon={CalendarClock} onClick={() => { setIvForm({ candidateId: '', round: 'Technical Round 1', date: todayISO(), time: '10:00', durationMins: 60, mode: 'Video', link: '', panelIds: [] }); setIvOpen(true); }}>Schedule interview</Button></div>}</div>
          {!interviews.length ? <EmptyState icon={CalendarClock} title="No interviews yet" description="Schedule an interview from here or from a candidate profile." /> : (
            <Card className="overflow-hidden"><div className="overflow-x-auto"><table className="table-base min-w-[920px]"><thead><tr><th>Candidate</th><th>Role / Round</th><th>Date & time</th><th>Mode</th><th>Panel</th><th>Status</th><th className="text-right">Actions</th></tr></thead><tbody>
              {interviews.slice().sort((a, b) => b.dateTime.localeCompare(a.dateTime)).map((iv) => { const c = candidates.find((x) => x.id === iv.candidateId); const r = reqOf(iv.requisitionId); const scores = scorecards.filter((x) => x.interviewId === iv.id || x.candidateId === iv.candidateId); return (
                <tr key={iv.id}><td><p className="text-xs font-bold text-ink-800">{c?.name || iv.candidateId}</p><p className="text-[11px] text-ink-500">{c?.email}</p></td><td><p className="text-xs font-medium text-ink-700">{r?.title || iv.requisitionId}</p><p className="text-[11px] text-ink-500">{iv.round} · {iv.durationMins} min</p></td><td><p className="text-xs font-semibold text-ink-800">{fmtDate(iv.dateTime)}</p><p className="text-[11px] text-ink-500">{iv.dateTime.slice(11, 16)}</p></td><td><Badge tone="neutral">{iv.mode}</Badge>{iv.calendarSynced && <p className="mt-1 text-[10px] text-emerald-600">Calendar synced</p>}</td><td><div className="flex max-w-[160px] flex-wrap gap-1">{iv.panelIds.map((id) => <span key={id} className="rounded bg-ink-100 px-1.5 py-0.5 text-[10px] text-ink-600">{empName(id).split(' ')[0]}</span>)}</div></td><td><Badge tone={iv.status === 'Scheduled' ? 'info' : iv.status === 'Completed' ? 'success' : 'danger'}>{iv.status}</Badge>{scores.length > 0 && <p className="mt-1 text-[10px] text-ink-400">{scores.length} scorecard{scores.length === 1 ? '' : 's'}</p>}</td>
                  <td className="text-right">{canManage && iv.status === 'Scheduled' && <div className="flex flex-wrap justify-end gap-1"><Button size="xs" onClick={() => { store.updateInterviewStatus(iv.id, 'Completed'); toast('Interview marked completed.', 'success'); }}>Complete</Button><Button size="xs" variant="secondary" onClick={() => { store.updateInterviewStatus(iv.id, 'No Show'); toast('Marked as no-show.', 'info'); }}>No show</Button><Button size="xs" variant="ghost" onClick={() => { store.updateInterviewStatus(iv.id, 'Cancelled'); toast('Interview cancelled. Candidate notified (simulated).', 'info'); }}>Cancel</Button></div>}{iv.status !== 'Scheduled' && <Button size="xs" variant="secondary" icon={Star} onClick={() => { setScForm({ candidateId: iv.candidateId, interviewId: iv.id, ratings: [3, 3, 3, 3], strengths: '', concerns: '', recommendation: 'Yes' }); setScOpen(true); }}>Scorecard</Button>}</td></tr>
              ); })}
            </tbody></table></div></Card>
          )}
        </div>
      )}

      {tab === 'offers' && (
        <div className="space-y-4">
          <p className="text-xs text-ink-500">Offer lifecycle: Draft → Pending Approval → Approved → Sent → Accepted / Declined → Convert to employee. Conversion creates the employee record, login account, onboarding checklist and updates the requisition.</p>
          {!offers.length ? <EmptyState icon={FileText} title="No offers yet" description="Open a candidate in the pipeline and create an offer." /> : offers.slice().sort((a, b) => b.createdOn.localeCompare(a.createdOn)).map((o) => { const c = candidates.find((x) => x.id === o.candidateId); const r = reqOf(o.requisitionId); const canConvert = o.status === 'Accepted' && !o.employeeId; return (
            <Card key={o.id} className="p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><Badge tone={OFFER_TONE[o.status]} dot>{o.status}</Badge><span className="text-[10px] font-semibold text-ink-400">{o.id} · created {fmtDate(o.createdOn)} · valid until {fmtDate(o.expiresOn)}</span></div>
                  <h3 className="mt-2 font-display text-lg font-bold text-ink-900">{c?.name || o.candidateId} <span className="text-sm font-medium text-ink-400">· {o.designation}</span></h3>
                  <p className="mt-0.5 text-xs text-ink-500">{r?.title || o.requisitionId} · {deptName(r?.departmentId || '')} · CTC {inr(o.ctcAnnual)} · joining {fmtDate(o.joiningDate)}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {(['Draft', 'Pending Approval', 'Approved', 'Sent', 'Accepted'] as const).map((s, i) => { const order = ['Draft', 'Pending Approval', 'Approved', 'Sent', 'Accepted']; const cur = order.indexOf(o.status); return <span key={s} className="inline-flex items-center gap-1">{i > 0 && <ChevronRight className="h-3 w-3 text-ink-300" />}<span className={cn('rounded-md px-2 py-1 text-[10px] font-semibold', cur >= i && o.status !== 'Declined' ? 'bg-emerald-50 text-emerald-700' : 'bg-ink-100 text-ink-400')}>{s}</span></span>; })}
                    {o.status === 'Declined' && <Badge tone="danger">Declined by candidate</Badge>}
                  </div>
                  {o.approvedBy && <p className="mt-2 text-[11px] text-ink-500">Approved by {o.approvedBy} on {fmtDate(o.approvedAt)}</p>}
                  {o.employeeId && <p className="mt-1 text-[11px] font-semibold text-emerald-700">Converted to employee {o.employeeId} · onboarding {o.onboardingRecordId || 'created'}</p>}
                  {o.notes && <p className="mt-1 text-[11px] text-ink-500">{o.notes}</p>}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2 lg:max-w-[280px] lg:justify-end">
                  {canManage && o.status === 'Draft' && <Button size="sm" icon={Send} onClick={() => { const res = store.submitOfferForApproval(o.id); toast(res.message, res.ok ? 'success' : 'error'); }}>Submit for approval</Button>}
                  {canApproveOffer && o.status === 'Pending Approval' && <><Button size="sm" icon={Check} onClick={() => { const res = store.approveOffer(o.id, 'Approved'); toast(res.message, res.ok ? 'success' : 'error'); }}>Approve offer</Button><Button size="sm" variant="secondary" icon={X} onClick={() => { const res = store.approveOffer(o.id, 'Rejected'); toast(res.message, res.ok ? 'success' : 'error'); }}>Reject</Button></>}
                  {canManage && o.status === 'Approved' && <Button size="sm" icon={Send} onClick={() => { const res = store.sendOffer(o.id); toast(res.message, res.ok ? 'success' : 'error'); }}>Send to candidate</Button>}
                  {o.status === 'Sent' && <><Button size="sm" onClick={() => respondOffer(o, true)}>Mark accepted</Button><Button size="sm" variant="secondary" onClick={() => respondOffer(o, false)}>Mark declined</Button></>}
                  {canConvert && <Button size="sm" icon={Plus} onClick={() => convertOffer(o)}>Convert to employee</Button>}
                  <Button size="sm" variant="secondary" icon={Download} onClick={() => offerPdf(o)}>Offer PDF</Button>
                  {c && <Button size="sm" variant="ghost" onClick={() => { setCandId(c.id); setCandPanel('none'); }}>Candidate</Button>}
                </div>
              </div>
            </Card>
          ); })}
        </div>
      )}

      {tab === 'careers' && (
        <div className="space-y-5">
          <Card className="overflow-hidden bg-gradient-to-r from-ink-900 to-brand-900 p-6 text-white sm:p-8"><p className="text-[11px] font-bold uppercase tracking-[0.15em] text-brand-300">Careers at {store.settings.companyName}</p><h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">Do the best work of your career.</h2><p className="mt-2 max-w-xl text-sm text-slate-300">This is a preview of the public careers page. Only requisitions marked Open and published to the career page appear here.</p></Card>
          {openReqs.filter((r) => r.published.careerPage).length === 0 ? <EmptyState icon={Globe2} title="No jobs published to the career page yet" description="Open a requisition and enable the Career page channel to publish it here." action={<Button size="sm" onClick={() => changeTab('requisitions')}>Go to requisitions</Button>} /> : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {openReqs.filter((r) => r.published.careerPage).map((r) => (
                <Card key={r.id} className="flex flex-col p-5">
                  <div className="flex items-start justify-between gap-2"><Badge tone="success">Open</Badge><span className="text-[11px] text-ink-400">{r.employmentType}</span></div>
                  <h3 className="mt-2 font-display text-base font-bold text-ink-900">{r.title}</h3>
                  <p className="text-[11px] text-ink-500">{deptName(r.departmentId)} · {locations.find((l) => l.id === r.locationId)?.name}</p>
                  <p className="mt-2 flex-1 text-xs leading-relaxed text-ink-600">{r.description}</p>
                  <p className="mt-2 text-[11px] text-ink-500">Experience budget up to {inr(r.budgetAnnual)}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">{Object.entries(r.published).filter(([, on]) => on).map(([ch]) => <Badge key={ch} tone="neutral">{CHANNELS.find((c) => c.key === ch)?.label || ch}</Badge>)}</div>
                  <Button size="sm" className="mt-4" onClick={() => toast('Application flow is simulated: in production this opens the branded careers portal and creates a candidate with source "Career Page".', 'info')}>Apply now</Button>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Candidate modal */}
      <Modal open={!!cand} onClose={() => { setCandId(null); if (params.has('candidate')) { params.delete('candidate'); setParams(params, { replace: true }); } }} title={cand?.name || ''} description={cand ? `${cand.id} · ${reqOf(cand.requisitionId)?.title || cand.requisitionId} · applied ${fmtDate(cand.appliedOn)} · source ${cand.source}` : ''} size="xl">
        {cand && (() => {
          const r = reqOf(cand.requisitionId); const ivs = interviews.filter((i) => i.candidateId === cand.id); const scs = scorecards.filter((s) => s.candidateId === cand.id); const offer = offerOfCand(cand.id);
          return (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-ink-50/70 p-4 text-xs sm:grid-cols-4">
                <div><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Email</p><p className="mt-0.5 break-all font-medium text-ink-800">{cand.email}</p></div>
                <div><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Phone</p><p className="mt-0.5 font-medium text-ink-800">{cand.phone}</p></div>
                <div><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Current company</p><p className="mt-0.5 font-medium text-ink-800">{cand.currentCompany}</p></div>
                <div><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Location</p><p className="mt-0.5 font-medium text-ink-800">{cand.currentLocation}</p></div>
                <div><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Experience</p><p className="mt-0.5 font-medium text-ink-800">{cand.experienceYears} years</p></div>
                <div><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Expected CTC</p><p className="mt-0.5 font-medium text-ink-800">{inr(cand.expectedCtc)}</p></div>
                <div><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Notice period</p><p className="mt-0.5 font-medium text-ink-800">{cand.noticePeriodDays} days</p></div>
                <div><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Resume</p><p className="mt-0.5 truncate font-medium text-brand-700">{cand.resumeName}</p></div>
                {cand.skills.length > 0 && <div className="col-span-2 sm:col-span-4"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Skills</p><div className="mt-1 flex flex-wrap gap-1">{cand.skills.map((s) => <span key={s} className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-medium text-ink-600 ring-1 ring-ink-200">{s}</span>)}</div></div>}
              </div>

              {canManage && !isViewer && (
                <div className="rounded-xl border border-ink-200 p-4">
                  <p className="mb-2 text-xs font-bold text-ink-800">Move candidate</p>
                  {cand.stage === 'Rejected' ? <InfoBanner tone="danger">Rejected{cand.rejectedReason ? `: ${cand.rejectedReason}` : ''}. You can still move the candidate back to an active stage below.</InfoBanner> : null}
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end">
                    <Field label="Pipeline stage" className="flex-1"><Select value={moveStage} onChange={(e) => setMoveStage(e.target.value)}>{recruitmentStages.map((s) => <option key={s} value={s}>{s}</option>)}{cand.stage !== 'Rejected' && <option value="Rejected">Rejected (not selected)</option>}</Select></Field>
                    {moveStage === 'Rejected' && <Field label="Rejection reason" className="flex-1"><Input value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="e.g. Skills do not match requirements" /></Field>}
                    <Button icon={Check} onClick={submitMove} disabled={moveStage === cand.stage && moveStage !== 'Rejected'}>Update stage</Button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {canManage && !isViewer && <Button size="sm" variant="secondary" icon={FileText} onClick={() => setCandPanel(candPanel === 'note' ? 'none' : 'note')}>Add note</Button>}
                {canManage && !isViewer && <Button size="sm" variant="secondary" icon={CalendarClock} onClick={() => { setCandPanel('schedule'); setIvForm({ candidateId: cand.id, round: 'Technical Round 1', date: todayISO(), time: '10:00', durationMins: 60, mode: 'Video', link: '', panelIds: [] }); }}>Schedule interview</Button>}
                {canManage && !isViewer && <Button size="sm" variant="secondary" icon={Star} onClick={() => { setCandPanel('scorecard'); setScForm({ candidateId: cand.id, interviewId: ivs[0]?.id || '', ratings: [3, 3, 3, 3], strengths: '', concerns: '', recommendation: 'Yes' }); }}>Submit scorecard</Button>}
                {canManage && !isViewer && !offer && <Button size="sm" icon={FileText} onClick={() => setCandPanel(candPanel === 'offer' ? 'none' : 'offer')}>Create offer</Button>}
                {offer && <Badge tone={OFFER_TONE[offer.status]}>Offer {offer.id} · {offer.status}</Badge>}
              </div>

              {candPanel === 'note' && <div className="rounded-xl border border-ink-200 p-4"><Field label="Add a note to this candidate"><Textarea className="min-h-[60px]" value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Interview feedback, follow-up, salary expectation notes..." /></Field><Button size="sm" className="mt-2" icon={Plus} onClick={() => { if (!noteText.trim()) { toast('Write a note first.', 'error'); return; } store.addCandidateNote(cand.id, noteText.trim()); setNoteText(''); toast('Note added.', 'success'); }}>Save note</Button></div>}
              {candPanel === 'schedule' && <div className="rounded-xl border border-ink-200 p-4"><p className="mb-3 text-xs font-bold text-ink-800">Schedule interview</p><div className="grid gap-3 sm:grid-cols-2"><Field label="Round"><Input value={ivForm.round} onChange={(e) => setIvForm({ ...ivForm, round: e.target.value })} placeholder="e.g. Technical Round 2" /></Field><Field label="Duration (mins)"><Input type="number" min={15} step={15} value={ivForm.durationMins} onChange={(e) => setIvForm({ ...ivForm, durationMins: Number(e.target.value) })} /></Field><Field label="Date" required><Input type="date" value={ivForm.date} onChange={(e) => setIvForm({ ...ivForm, date: e.target.value })} /></Field><Field label="Time" required><Input type="time" value={ivForm.time} onChange={(e) => setIvForm({ ...ivForm, time: e.target.value })} /></Field><Field label="Mode"><Select value={ivForm.mode} onChange={(e) => setIvForm({ ...ivForm, mode: e.target.value as Interview['mode'] })}>{['Video', 'Onsite', 'Phone'].map((m) => <option key={m}>{m}</option>)}</Select></Field><Field label="Meeting link (optional)"><Input value={ivForm.link} onChange={(e) => setIvForm({ ...ivForm, link: e.target.value })} placeholder="https://meet..." /></Field><div className="sm:col-span-2"><p className="mb-1.5 text-[11px] font-semibold text-ink-600">Interview panel (select at least one)</p><div className="flex flex-wrap gap-1.5">{employees.filter((e) => e.status !== 'Terminated').slice(0, 24).map((e) => { const on = ivForm.panelIds.includes(e.id); return <button key={e.id} onClick={() => setIvForm({ ...ivForm, panelIds: on ? ivForm.panelIds.filter((x) => x !== e.id) : [...ivForm.panelIds, e.id] })} className={cn('rounded-lg border px-2 py-1 text-[11px] font-medium transition', on ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-ink-200 text-ink-500 hover:border-ink-300')}>{e.firstName} {e.lastName}</button>; })}</div></div></div><Button size="sm" className="mt-3" icon={CalendarClock} onClick={scheduleIv}>Schedule & sync calendar</Button></div>}
              {candPanel === 'scorecard' && <div className="rounded-xl border border-ink-200 p-4"><p className="mb-3 text-xs font-bold text-ink-800">Structured scorecard</p><div className="space-y-2.5">{PANEL_SKILLS.map((k, i) => <div key={k} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><span className="text-xs font-medium text-ink-700">{k}</span><div className="flex items-center gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => { const next = [...scForm.ratings]; next[i] = n; setScForm({ ...scForm, ratings: next }); }} className={cn('h-7 w-7 rounded-lg text-[11px] font-bold', scForm.ratings[i] >= n ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-500')}>{n}</button>)}</div></div>)}</div><div className="mt-3 grid gap-3 sm:grid-cols-2"><Field label="Strengths" required><Textarea className="min-h-[55px]" value={scForm.strengths} onChange={(e) => setScForm({ ...scForm, strengths: e.target.value })} /></Field><Field label="Concerns" required><Textarea className="min-h-[55px]" value={scForm.concerns} onChange={(e) => setScForm({ ...scForm, concerns: e.target.value })} /></Field></div><div className="mt-3 flex flex-wrap items-end gap-2"><Field label="Recommendation" className="w-48"><Select value={scForm.recommendation} onChange={(e) => setScForm({ ...scForm, recommendation: e.target.value as typeof scForm.recommendation })}>{['Strong Yes', 'Yes', 'No', 'Strong No'].map((x) => <option key={x}>{x}</option>)}</Select></Field><Button size="sm" icon={Star} onClick={submitSc}>Submit scorecard</Button></div></div>}
              {candPanel === 'offer' && <div className="rounded-xl border border-ink-200 p-4"><p className="mb-3 text-xs font-bold text-ink-800">Create offer</p><div className="grid gap-3 sm:grid-cols-2"><Field label="Designation" required><Input value={offerForm.designation} onChange={(e) => setOfferForm({ ...offerForm, designation: e.target.value })} /></Field><Field label="Annual CTC (₹)" required><Input type="number" step={50000} value={offerForm.ctcAnnual} onChange={(e) => setOfferForm({ ...offerForm, ctcAnnual: Number(e.target.value) })} /></Field><Field label="Joining date" required><Input type="date" value={offerForm.joiningDate} onChange={(e) => setOfferForm({ ...offerForm, joiningDate: e.target.value })} /></Field><Field label="Offer valid until" required><Input type="date" value={offerForm.expiresOn} onChange={(e) => setOfferForm({ ...offerForm, expiresOn: e.target.value })} /></Field></div><Button size="sm" className="mt-3" icon={FileText} onClick={createOffer}>Create draft offer</Button></div>}

              <div className="grid gap-5 lg:grid-cols-2">
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-400">Interviews ({ivs.length})</h4>
                  {!ivs.length ? <p className="text-xs text-ink-500">No interviews scheduled yet.</p> : <div className="space-y-2">{ivs.map((iv) => <div key={iv.id} className="rounded-xl border border-ink-100 p-3"><div className="flex items-start justify-between gap-2"><p className="text-xs font-bold text-ink-800">{iv.round}</p><Badge tone={iv.status === 'Completed' ? 'success' : iv.status === 'Scheduled' ? 'info' : 'danger'}>{iv.status}</Badge></div><p className="mt-0.5 text-[11px] text-ink-500">{fmtDate(iv.dateTime)} at {iv.dateTime.slice(11, 16)} · {iv.mode} · {iv.durationMins} min · panel {iv.panelIds.map(empName).join(', ')}</p></div>)}</div>}
                  <h4 className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-ink-400">Scorecards ({scs.length})</h4>
                  {!scs.length ? <p className="text-xs text-ink-500">No scorecards submitted yet.</p> : <div className="space-y-2">{scs.map((s) => <div key={s.id} className="rounded-xl border border-ink-100 p-3"><div className="flex items-start justify-between gap-2"><p className="text-xs font-bold text-ink-800">{empName(s.interviewerId)} <span className="font-normal text-ink-400">· {fmtDate(s.submittedAt)}</span></p><Badge tone={s.recommendation.includes('Yes') ? 'success' : 'danger'}>{s.recommendation}</Badge></div><div className="mt-1.5 flex flex-wrap gap-1.5">{Object.entries(s.competencies).map(([k, v]) => <span key={k} className="rounded-md bg-ink-50 px-1.5 py-0.5 text-[10px] text-ink-600">{k}: <b>{v}</b>/5</span>)}</div><p className="mt-1.5 text-[11px] leading-relaxed text-ink-600"><b>+</b> {s.strengths} <b className="ml-1">−</b> {s.concerns}</p></div>)}</div>}
                </div>
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-400">Recruiter notes ({cand.notes.length})</h4>
                  {!cand.notes.length ? <p className="text-xs text-ink-500">No notes yet. Add call summaries and interview feedback here.</p> : <div className="space-y-2">{cand.notes.slice().reverse().map((n, i) => <div key={i} className="rounded-xl border border-ink-100 p-3"><p className="whitespace-pre-line text-xs leading-relaxed text-ink-700">{n.text}</p><p className="mt-1 text-[10px] text-ink-400">{n.by} · {fmtDate(n.date)}</p></div>)}</div>}
                  <h4 className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-ink-400">Resume parsing</h4>
                  <div className="rounded-xl bg-ink-50 p-3 text-[11px] leading-relaxed text-ink-600">{cand.parsed ? `Resume "${cand.resumeName}" was parsed on upload (simulated): skills, current company, experience and location were pre-filled for recruiter verification.` : `Resume "${cand.resumeName}" was attached manually. Upload via Add candidate to simulate resume parsing.`}</div>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Requisition modal */}
      <Modal open={reqOpen} onClose={() => setReqOpen(false)} title={reqEdit ? 'Edit requisition' : 'New requisition'} description="Requisitions need a four-step approval before opening. Budget and headcount are checked against hiring manager and finance review." size="xl" footer={<><Button variant="secondary" onClick={() => setReqOpen(false)}>Cancel</Button><Button icon={Briefcase} onClick={saveReq}>{reqEdit ? 'Save changes' : 'Create requisition for approval'}</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Job title" required className="sm:col-span-2"><Input value={reqForm.title} onChange={(e) => setReqForm({ ...reqForm, title: e.target.value })} placeholder="e.g. Senior Frontend Engineer" /></Field>
          <Field label="Department" required><Select value={reqForm.departmentId} onChange={(e) => setReqForm({ ...reqForm, departmentId: e.target.value })}>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
          <Field label="Location" required><Select value={reqForm.locationId} onChange={(e) => setReqForm({ ...reqForm, locationId: e.target.value })}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>
          <Field label="Employment type"><Select value={reqForm.employmentType} onChange={(e) => setReqForm({ ...reqForm, employmentType: e.target.value as Requisition['employmentType'] })}>{['Full-time', 'Part-time', 'Contract', 'Intern'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
          <Field label="Openings" required><Input type="number" min={1} max={50} value={reqForm.openings} onChange={(e) => setReqForm({ ...reqForm, openings: Number(e.target.value) })} /></Field>
          <Field label="Annual budget (₹)" required hint="Per position. Finance validates against department budget."><Input type="number" min={100000} step={50000} value={reqForm.budgetAnnual} onChange={(e) => setReqForm({ ...reqForm, budgetAnnual: Number(e.target.value) })} /></Field>
          <Field label="Priority"><Select value={reqForm.priority} onChange={(e) => setReqForm({ ...reqForm, priority: e.target.value as Requisition['priority'] })}>{['Low', 'Medium', 'High', 'Urgent'].map((p) => <option key={p}>{p}</option>)}</Select></Field>
          <Field label="Hiring manager" required><Select value={reqForm.hiringManagerId} onChange={(e) => setReqForm({ ...reqForm, hiringManagerId: e.target.value })}><option value="">Select hiring manager</option>{employees.filter((e) => e.status !== 'Terminated').map((e) => <option key={e.id} value={e.id}>{fullName(e)} — {e.designation}</option>)}</Select></Field>
          <Field label="Recruiter"><Select value={reqForm.recruiterId} onChange={(e) => setReqForm({ ...reqForm, recruiterId: e.target.value })}><option value="">Unassigned</option>{employees.filter((e) => e.status !== 'Terminated').map((e) => <option key={e.id} value={e.id}>{fullName(e)} — {e.designation}</option>)}</Select></Field>
          <Field label="Target fill date" required><Input type="date" value={reqForm.targetDate} onChange={(e) => setReqForm({ ...reqForm, targetDate: e.target.value })} /></Field>
          <Field label="Job description" className="sm:col-span-2"><Textarea className="min-h-[80px]" value={reqForm.description} onChange={(e) => setReqForm({ ...reqForm, description: e.target.value })} placeholder="About the role, team and impact..." /></Field>
          <Field label="Requirements (one per line)" className="sm:col-span-2"><Textarea className="min-h-[80px]" value={reqForm.requirements} onChange={(e) => setReqForm({ ...reqForm, requirements: e.target.value })} placeholder="5+ years building React applications&#10;Strong TypeScript skills&#10;Experience with design systems" /></Field>
        </div>
      </Modal>

      {/* Add candidate modal */}
      <Modal open={candOpen} onClose={() => setCandOpen(false)} title="Add candidate" description="Attach a resume to simulate parsing — skills, company and experience can be pre-filled for review. New candidates land in Applied." size="xl" footer={<><Button variant="secondary" onClick={() => setCandOpen(false)}>Cancel</Button><Button icon={Plus} onClick={addCandidate}>Add to pipeline</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required><Input value={candForm.name} onChange={(e) => setCandForm({ ...candForm, name: e.target.value })} placeholder="Candidate name" /></Field>
          <Field label="Email" required><Input type="email" value={candForm.email} onChange={(e) => setCandForm({ ...candForm, email: e.target.value })} placeholder="name@example.com" /></Field>
          <Field label="Phone"><Input value={candForm.phone} onChange={(e) => setCandForm({ ...candForm, phone: e.target.value })} placeholder="+91 98xxxxxx" /></Field>
          <Field label="Requisition" required><Select value={candForm.requisitionId} onChange={(e) => setCandForm({ ...candForm, requisitionId: e.target.value })}><option value="">Select requisition</option>{requisitions.filter((r) => ['Open', 'Approved'].includes(r.status)).map((r) => <option key={r.id} value={r.id}>{r.title} — {r.status}</option>)}{requisitions.filter((r) => !['Open', 'Approved'].includes(r.status)).map((r) => <option key={r.id} value={r.id}>{r.title} — {r.status} (not open)</option>)}</Select></Field>
          <Field label="Source"><Select value={candForm.source} onChange={(e) => setCandForm({ ...candForm, source: e.target.value as Candidate['source'] })}>{SOURCES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
          <Field label="Current company"><Input value={candForm.currentCompany} onChange={(e) => setCandForm({ ...candForm, currentCompany: e.target.value })} placeholder="e.g. Acme Corp" /></Field>
          <Field label="Experience (years)"><Input type="number" min={0} step={0.5} value={candForm.experienceYears} onChange={(e) => setCandForm({ ...candForm, experienceYears: Number(e.target.value) })} /></Field>
          <Field label="Expected CTC (₹)"><Input type="number" step={50000} value={candForm.expectedCtc} onChange={(e) => setCandForm({ ...candForm, expectedCtc: Number(e.target.value) })} /></Field>
          <Field label="Notice period (days)"><Input type="number" min={0} value={candForm.noticePeriodDays} onChange={(e) => setCandForm({ ...candForm, noticePeriodDays: Number(e.target.value) })} /></Field>
          <Field label="Current location"><Input value={candForm.currentLocation} onChange={(e) => setCandForm({ ...candForm, currentLocation: e.target.value })} /></Field>
          <Field label="Skills" hint="Comma-separated"><Input value={candForm.skills} onChange={(e) => setCandForm({ ...candForm, skills: e.target.value })} placeholder="React, TypeScript, Node.js" /></Field>
          <Field label="Resume (simulated parsing)" hint="Selecting a file marks the resume as parsed and fills sample skills if empty.">
            <label className="flex h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-dashed border-ink-300 px-3 text-xs font-semibold text-ink-600 hover:border-brand-400 hover:bg-brand-50/40"><FileText className="h-4 w-4 text-brand-600" /><span className="truncate">{candForm.resumeFile || 'Choose resume (PDF / DOCX)'}</span><input type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setCandForm((prev) => ({ ...prev, resumeFile: f.name, skills: prev.skills || 'Communication, Problem solving, Stakeholder management', currentCompany: prev.currentCompany || 'Previous Employer', experienceYears: prev.experienceYears || 4 })); }} /></label>
          </Field>
        </div>
      </Modal>

      {/* Schedule interview modal */}
      <Modal open={ivOpen} onClose={() => setIvOpen(false)} title="Schedule interview" description="Panel members receive a calendar invite (simulated). The candidate gets an email with the meeting link." size="lg" footer={<><Button variant="secondary" onClick={() => setIvOpen(false)}>Cancel</Button><Button icon={CalendarClock} onClick={scheduleIv}>Schedule interview</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Candidate" required className="sm:col-span-2"><Select value={ivForm.candidateId} onChange={(e) => setIvForm({ ...ivForm, candidateId: e.target.value })}><option value="">Select candidate</option>{candidates.filter((c) => !['Hired', 'Rejected'].includes(c.stage)).map((c) => <option key={c.id} value={c.id}>{c.name} — {reqOf(c.requisitionId)?.title || c.requisitionId}</option>)}</Select></Field>
          <Field label="Round" required><Input value={ivForm.round} onChange={(e) => setIvForm({ ...ivForm, round: e.target.value })} /></Field>
          <Field label="Duration (mins)"><Input type="number" min={15} step={15} value={ivForm.durationMins} onChange={(e) => setIvForm({ ...ivForm, durationMins: Number(e.target.value) })} /></Field>
          <Field label="Date" required><Input type="date" value={ivForm.date} onChange={(e) => setIvForm({ ...ivForm, date: e.target.value })} /></Field>
          <Field label="Time" required><Input type="time" value={ivForm.time} onChange={(e) => setIvForm({ ...ivForm, time: e.target.value })} /></Field>
          <Field label="Mode"><Select value={ivForm.mode} onChange={(e) => setIvForm({ ...ivForm, mode: e.target.value as Interview['mode'] })}>{['Video', 'Onsite', 'Phone'].map((m) => <option key={m}>{m}</option>)}</Select></Field>
          <Field label="Meeting link (optional)"><Input value={ivForm.link} onChange={(e) => setIvForm({ ...ivForm, link: e.target.value })} placeholder="https://meet.google.com/..." /></Field>
          <div className="sm:col-span-2"><p className="mb-1.5 text-[11px] font-semibold text-ink-600">Panel (select at least one)</p><div className="flex max-h-[140px] flex-wrap gap-1.5 overflow-auto">{employees.filter((e) => e.status !== 'Terminated').map((e) => { const on = ivForm.panelIds.includes(e.id); return <button key={e.id} onClick={() => setIvForm({ ...ivForm, panelIds: on ? ivForm.panelIds.filter((x) => x !== e.id) : [...ivForm.panelIds, e.id] })} className={cn('rounded-lg border px-2 py-1 text-[11px] font-medium transition', on ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-ink-200 text-ink-500 hover:border-ink-300')}>{e.firstName} {e.lastName} · {e.designation}</button>; })}</div></div>
        </div>
      </Modal>

      {/* Scorecard modal */}
      <Modal open={scOpen} onClose={() => setScOpen(false)} title="Submit interview scorecard" description="Rate each competency from 1 to 5. Scorecards are visible to recruiters and hiring managers for a structured debrief." size="lg" footer={<><Button variant="secondary" onClick={() => setScOpen(false)}>Cancel</Button><Button icon={Star} onClick={submitSc}>Submit scorecard</Button></>}>
        <div className="space-y-4">
          <Field label="Candidate" required><Select value={scForm.candidateId} onChange={(e) => setScForm({ ...scForm, candidateId: e.target.value })}><option value="">Select candidate</option>{candidates.filter((c) => !['Hired', 'Rejected'].includes(c.stage)).map((c) => <option key={c.id} value={c.id}>{c.name} — {reqOf(c.requisitionId)?.title || c.requisitionId}</option>)}</Select></Field>
          {PANEL_SKILLS.map((k, i) => <div key={k} className="flex flex-col gap-2 rounded-xl border border-ink-200 p-3 sm:flex-row sm:items-center sm:justify-between"><span className="text-xs font-semibold text-ink-700">{k}</span><div className="flex items-center gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => { const next = [...scForm.ratings]; next[i] = n; setScForm({ ...scForm, ratings: next }); }} className={cn('h-8 w-8 rounded-lg text-xs font-bold', scForm.ratings[i] >= n ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-500 hover:bg-ink-200')}>{n}</button>)}</div></div>)}
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Strengths" required><Textarea className="min-h-[65px]" value={scForm.strengths} onChange={(e) => setScForm({ ...scForm, strengths: e.target.value })} placeholder="Evidence of what went well" /></Field><Field label="Concerns" required><Textarea className="min-h-[65px]" value={scForm.concerns} onChange={(e) => setScForm({ ...scForm, concerns: e.target.value })} placeholder="Gaps or risks to probe" /></Field></div>
          <Field label="Hiring recommendation"><Select value={scForm.recommendation} onChange={(e) => setScForm({ ...scForm, recommendation: e.target.value as typeof scForm.recommendation })}>{['Strong Yes', 'Yes', 'No', 'Strong No'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        </div>
      </Modal>

      {/* Bulk message modal */}
      <Modal open={msgOpen} onClose={() => setMsgOpen(false)} title="Send bulk candidate messages" description="Emails are simulated in this demo: the message is recorded in the communication log and shown in the candidate's record. Template variables: {{candidate_name}}, {{role}}." size="xl" footer={<><Button variant="secondary" onClick={() => setMsgOpen(false)}>Cancel</Button><Button icon={Send} disabled={!msgForm.ids.length || !msgForm.subject.trim() || !msgForm.body.trim()} onClick={() => { const rc = msgForm.ids.map((id) => candidates.find((c) => c.id === id)).filter(Boolean) as Candidate[]; const sent = rc.length; store.sendCandidateMessage(msgForm.ids, msgForm.template, msgForm.subject.trim(), msgForm.body.trim()); toast(`${sent} message${sent === 1 ? '' : 's'} queued and recorded in the communication log (simulated email).`, 'success'); setMsgOpen(false); }}>Send to {msgForm.ids.length} candidate{msgForm.ids.length === 1 ? '' : 's'}</Button></>}>
        <div className="grid gap-4 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <p className="mb-2 text-xs font-bold text-ink-700">Recipients ({msgForm.ids.length} selected)</p>
            <div className="mb-2 flex gap-2"><Button size="xs" variant="secondary" onClick={() => setMsgForm({ ...msgForm, ids: candidates.filter((c) => !['Rejected'].includes(c.stage)).map((c) => c.id) })}>Select active</Button><Button size="xs" variant="ghost" onClick={() => setMsgForm({ ...msgForm, ids: [] })}>Clear</Button></div>
            <div className="max-h-[300px] space-y-1 overflow-auto rounded-xl border border-ink-200 p-2">{candidates.slice(0, 60).map((c) => { const on = msgForm.ids.includes(c.id); return <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-ink-50"><input type="checkbox" checked={on} onChange={(e) => setMsgForm({ ...msgForm, ids: e.target.checked ? [...msgForm.ids, c.id] : msgForm.ids.filter((x) => x !== c.id) })} className="accent-brand-600" /><div className="min-w-0"><p className="truncate text-xs font-semibold text-ink-800">{c.name}</p><p className="truncate text-[10px] text-ink-500">{c.stage} · {reqOf(c.requisitionId)?.title}</p></div></label>; })}</div>
          </div>
          <div className="space-y-3 lg:col-span-3">
            <Field label="Template"><Select value={msgForm.template} onChange={(e) => { const t = e.target.value; const subj = t === 'Interview invite' ? 'Next steps with NovaOrbit Technologies' : t === 'Rejection' ? 'Update on your application' : t === 'Offer follow-up' ? 'Your offer from NovaOrbit Technologies' : 'A quick update'; const body = t === 'Rejection' ? 'Hi {{candidate_name}},\n\nThank you for taking the time to speak with us about {{role}}. After careful consideration, we have decided not to move forward at this time.\n\nWe appreciate your interest in NovaOrbit and wish you the best in your search.\n\nWarm regards,\nTalent Acquisition, NovaOrbit Technologies' : t === 'Offer follow-up' ? 'Hi {{candidate_name}},\n\nCongratulations again on your offer for {{role}}! We are excited to have you join us. Please let us know if you have any questions about the offer or joining formalities.\n\nBest regards,\nTalent Acquisition, NovaOrbit Technologies' : t === 'Interview invite' ? 'Hi {{candidate_name}},\n\nThank you for your interest in {{role}} at NovaOrbit. We would like to move forward with the next step in your application. Our team will share the schedule shortly.\n\nBest regards,\nTalent Acquisition, NovaOrbit Technologies' : 'Hi {{candidate_name}},\n\nWe wanted to share a quick update on your application for {{role}}. We will be in touch shortly with next steps.\n\nBest regards,\nTalent Acquisition, NovaOrbit Technologies'; setMsgForm({ ...msgForm, template: t, subject: subj, body }); }}>{['Interview invite', 'Rejection', 'Offer follow-up', 'General update', 'Custom'].map((t) => <option key={t}>{t}</option>)}</Select></Field>
            <Field label="Subject" required><Input value={msgForm.subject} onChange={(e) => setMsgForm({ ...msgForm, subject: e.target.value })} /></Field>
            <Field label="Message body" required><Textarea className="min-h-[200px]" value={msgForm.body} onChange={(e) => setMsgForm({ ...msgForm, body: e.target.value })} /></Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}
