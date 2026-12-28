import type { StateCreator } from 'zustand';
import type { AppStore } from './types';
import type { Candidate, CommLog, Employee, Interview, Offer, OnboardingRecord, OnboardingTemplate, Requisition, Scorecard, UserAccount } from '../types';
import { fullName, todayISO, uid } from '../lib/utils';
import { accountForEmployee, accountsForRoles, actorOf, makeAudit, makeNotifications } from './helpers';

export interface RequisitionInput {
  id?: string;
  title: string;
  departmentId: string;
  locationId: string;
  employmentType: Requisition['employmentType'];
  openings: number;
  budgetAnnual: number;
  hiringManagerId: string;
  recruiterId: string;
  priority: Requisition['priority'];
  targetDate: string;
  description: string;
  requirements: string[];
}

export interface CandidateInput {
  name: string;
  email: string;
  phone: string;
  requisitionId: string;
  source: Candidate['source'];
  currentCompany: string;
  experienceYears: number;
  expectedCtc: number;
  noticePeriodDays: number;
  currentLocation: string;
  skills: string[];
  resumeName?: string;
  parsed?: boolean;
}

export interface TalentSlice {
  saveRequisition: (input: RequisitionInput) => { ok: boolean; message: string; id?: string };
  approveRequisitionStep: (reqId: string, decision: 'Approved' | 'Rejected') => { ok: boolean; message: string };
  setRequisitionStatus: (reqId: string, status: 'Open' | 'On Hold' | 'Closed') => { ok: boolean; message: string };
  togglePublishing: (reqId: string, channel: keyof Requisition['published']) => void;
  addCandidate: (input: CandidateInput) => { ok: boolean; message: string; id?: string };
  moveCandidate: (id: string, stage: string, reason?: string) => void;
  addCandidateNote: (id: string, text: string) => void;
  scheduleInterview: (input: { candidateId: string; round: string; dateTime: string; durationMins: number; mode: Interview['mode']; meetingLink?: string; panelIds: string[] }) => { ok: boolean; message: string };
  updateInterviewStatus: (id: string, status: Interview['status']) => void;
  submitScorecard: (input: { candidateId: string; interviewId?: string; competencies: Record<string, number>; strengths: string; concerns: string; recommendation: Scorecard['recommendation'] }) => { ok: boolean; message: string };
  createOffer: (input: { candidateId: string; designation: string; ctcAnnual: number; joiningDate: string; expiresOn: string; notes?: string }) => { ok: boolean; message: string; id?: string };
  submitOfferForApproval: (id: string) => { ok: boolean; message: string };
  approveOffer: (id: string, decision: 'Approved' | 'Rejected', note?: string) => { ok: boolean; message: string };
  sendOffer: (id: string) => { ok: boolean; message: string };
  respondOffer: (id: string, accepted: boolean, note?: string) => { ok: boolean; message: string };
  convertOfferToEmployee: (id: string) => { ok: boolean; message: string; employeeId?: string };
  sendCandidateMessage: (candidateIds: string[], template: string, subject: string, body: string) => void;
  updateRecruitmentStages: (stages: string[]) => void;
}

function addAudit(s: AppStore, action: Parameters<typeof makeAudit>[1], entity: string, description: string, extra?: Parameters<typeof makeAudit>[4]) {
  return [makeAudit(s, action, entity, description, extra), ...s.auditLog];
}

function nextNum(list: { id: string }[], prefix: string) {
  return list.reduce((m, x) => Math.max(m, Number(x.id.replace(/\D/g, '')) || 0), 0) + 1;
}

function canApproveStep(role: string, actorRole: string, actorId: string, req: Requisition) {
  if (actorRole === 'super_admin') return true;
  if (role === 'Hiring Manager') return (actorRole === 'manager' && actorId === req.hiringManagerId) || actorRole === 'hr_admin';
  if (role === 'Finance') return actorRole === 'payroll_officer' || actorRole === 'hr_admin';
  if (role === 'HR Admin') return actorRole === 'hr_admin';
  if (role === 'Executive') return actorRole === 'executive';
  return false;
}

export const createTalentSlice: StateCreator<AppStore, [], [], TalentSlice> = (set, get) => ({
  saveRequisition: (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!['super_admin', 'hr_admin', 'recruiter', 'manager'].includes(actor.actorRole)) return { ok: false, message: 'You do not have permission to create requisitions.' };
    if (!input.title.trim() || !input.departmentId || !input.locationId) return { ok: false, message: 'Add the role title, department and location.' };
    if (!Number.isFinite(input.openings) || input.openings < 1) return { ok: false, message: 'Openings must be at least 1.' };
    if (!Number.isFinite(input.budgetAnnual) || input.budgetAnnual <= 0) return { ok: false, message: 'Enter a valid annual budget.' };
    if (!input.hiringManagerId) return { ok: false, message: 'Select a hiring manager.' };
    const existing = input.id ? state.requisitions.find((r) => r.id === input.id) : undefined;
    if (existing) {
      if (!['Draft', 'Pending Approval', 'Approved', 'On Hold'].includes(existing.status)) return { ok: false, message: 'Open or closed requisitions cannot be edited. Put the role on hold to make changes.' };
      set((s) => ({
        requisitions: s.requisitions.map((r) => (r.id === existing.id ? { ...r, ...input, id: existing.id } : r)),
        auditLog: addAudit(s, 'update', 'Requisition', `Updated requisition ${existing.id} — ${input.title}`, { entityId: existing.id }),
      }));
      return { ok: true, message: 'Requisition updated.', id: existing.id };
    }
    const id = `REQ-${String(nextNum(state.requisitions, 'REQ')).padStart(3, '0')}`;
    const req: Requisition = {
      id, title: input.title.trim(), departmentId: input.departmentId, locationId: input.locationId, employmentType: input.employmentType, openings: input.openings,
      budgetAnnual: input.budgetAnnual, hiringManagerId: input.hiringManagerId, recruiterId: input.recruiterId || state.accounts.find((a) => a.role === 'recruiter')?.employeeId || input.hiringManagerId,
      priority: input.priority, status: 'Pending Approval', createdOn: todayISO(), targetDate: input.targetDate || todayISO(), description: input.description.trim(),
      requirements: input.requirements.filter((r) => r.trim()), published: { careerPage: false, linkedin: false, naukri: false, indeed: false },
      approvalChain: [
        { role: 'Hiring Manager', approverId: input.hiringManagerId, status: 'Pending' },
        { role: 'Finance', approverId: state.employees.find((e) => e.departmentId === 'DEPT-FIN' && e.designation.includes('CFO'))?.id || state.employees[11].id, status: 'Pending' },
        { role: 'HR Admin', approverId: state.employees[2].id, status: 'Pending' },
        { role: 'Executive', approverId: state.employees[0].id, status: 'Pending' },
      ],
    };
    const hmAcc = accountForEmployee(state, input.hiringManagerId);
    const notes = makeNotifications(state, hmAcc ? [hmAcc.id] : [], { title: 'Requisition awaiting your approval', message: `New requisition ${id} for ${req.title} (${req.openings} opening${req.openings === 1 ? '' : 's'}) needs approval.`, type: 'approval', link: '/recruitment?tab=requisitions' });
    set((s) => ({
      requisitions: [req, ...s.requisitions],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'Requisition', `Raised requisition ${id} for ${req.title} (${req.openings} opening${req.openings === 1 ? '' : 's'}, budget ₹${req.budgetAnnual.toLocaleString('en-IN')})`, { entityId: id }),
    }));
    return { ok: true, message: `Requisition ${id} submitted for approval.`, id };
  },

  approveRequisitionStep: (reqId, decision) => {
    const state = get();
    const actor = actorOf(state);
    const req = state.requisitions.find((r) => r.id === reqId);
    if (!req) return { ok: false, message: 'Requisition not found.' };
    if (req.status !== 'Pending Approval') return { ok: false, message: `This requisition is ${req.status.toLowerCase()} and has no pending approval.` };
    const stepIdx = req.approvalChain.findIndex((s) => s.status === 'Pending');
    if (stepIdx === -1) return { ok: false, message: 'No approval step is pending.' };
    const step = req.approvalChain[stepIdx];
    if (!canApproveStep(step.role, actor.actorRole, actor.actorId, req)) return { ok: false, message: `This step needs approval from: ${step.role}. Sign in with that role (or Super Admin) to approve it.` };
    const chain = req.approvalChain.map((s, i) => (i === stepIdx ? { ...s, status: decision } : s));
    const allApproved = decision === 'Approved' && chain.every((s) => s.status === 'Approved');
    const status: Requisition['status'] = decision === 'Rejected' ? 'Draft' : allApproved ? 'Approved' : 'Pending Approval';
    const recruiterAcc = accountForEmployee(state, req.recruiterId);
    const ownerAcc = accountForEmployee(state, req.hiringManagerId);
    const notes = makeNotifications(state, [recruiterAcc?.id || '', ownerAcc?.id || ''], {
      title: decision === 'Rejected' ? `Requisition ${req.id} rejected at ${step.role} step` : allApproved ? `Requisition ${req.id} approved — ready to open` : `Requisition ${req.id}: ${step.role} approved`,
      message: decision === 'Rejected' ? `${actor.actorName} rejected the ${step.role} step for ${req.title}.` : allApproved ? `All approvals are complete for ${req.title}. Open the role to start sourcing.` : `${step.role} step approved by ${actor.actorName}. Next step: ${chain.find((s) => s.status === 'Pending')?.role || '—'}.`,
      type: decision === 'Rejected' ? 'warning' : allApproved ? 'success' : 'info', link: '/recruitment?tab=requisitions',
    });
    set((s) => ({
      requisitions: s.requisitions.map((r) => (r.id === reqId ? { ...r, approvalChain: chain, status } : r)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, decision === 'Approved' ? 'approve' : 'reject', 'Requisition', `${decision} ${step.role} step for requisition ${req.id} — ${req.title}`, { entityId: reqId }),
    }));
    return { ok: true, message: decision === 'Rejected' ? `Rejected. Requisition moved back to Draft.` : allApproved ? 'All approvals complete. Requisition is approved and ready to open.' : `${step.role} step approved. Next step: ${chain.find((s) => s.status === 'Pending')?.role}.` };
  },

  setRequisitionStatus: (reqId, status) => {
    const state = get();
    const actor = actorOf(state);
    if (!['super_admin', 'hr_admin', 'recruiter'].includes(actor.actorRole)) return { ok: false, message: 'You do not have permission to change job status.' };
    const req = state.requisitions.find((r) => r.id === reqId);
    if (!req) return { ok: false, message: 'Requisition not found.' };
    if (status === 'Open' && req.status !== 'Approved' && req.status !== 'On Hold') return { ok: false, message: 'Only an approved or on-hold requisition can be opened.' };
    if (status === 'Closed' && req.status === 'Pending Approval') return { ok: false, message: 'A requisition awaiting approval cannot be closed.' };
    set((s) => ({
      requisitions: s.requisitions.map((r) => (r.id === reqId ? { ...r, status, published: status === 'Open' ? r.published : { careerPage: false, linkedin: false, naukri: false, indeed: false } } : r)),
      auditLog: addAudit(s, 'update', 'Requisition', `Changed requisition ${req.id} (${req.title}) status to ${status}`, { entityId: reqId, before: req.status, after: status }),
    }));
    return { ok: true, message: status === 'Open' ? `${req.title} is now open. Publish it to job boards when ready.` : `Requisition marked as ${status}.` };
  },

  togglePublishing: (reqId, channel) => {
    const state = get();
    const req = state.requisitions.find((r) => r.id === reqId);
    if (!req || req.status !== 'Open') return;
    const nextVal = !req.published[channel];
    set((s) => ({
      requisitions: s.requisitions.map((r) => (r.id === reqId ? { ...r, published: { ...r.published, [channel]: nextVal } } : r)),
      auditLog: addAudit(s, 'update', 'JobPosting', `${nextVal ? 'Published' : 'Unpublished'} "${req.title}" on ${channel}`, { entityId: reqId }),
    }));
  },

  addCandidate: (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!['super_admin', 'hr_admin', 'recruiter'].includes(actor.actorRole)) return { ok: false, message: 'Only recruiters and HR can add candidates.' };
    const req = state.requisitions.find((r) => r.id === input.requisitionId);
    if (!req) return { ok: false, message: 'Select a valid requisition.' };
    if (!['Open', 'Approved', 'On Hold'].includes(req.status)) return { ok: false, message: 'Candidates can only be added to an approved or open requisition.' };
    if (!input.name.trim() || !input.email.trim()) return { ok: false, message: 'Candidate name and email are required.' };
    if (state.candidates.some((c) => c.email.toLowerCase() === input.email.trim().toLowerCase() && c.requisitionId === input.requisitionId)) return { ok: false, message: 'This candidate has already applied to this requisition.' };
    const id = `CAND-${String(nextNum(state.candidates, 'CAND')).padStart(3, '0')}`;
    const cand: Candidate = {
      id, name: input.name.trim(), email: input.email.trim().toLowerCase(), phone: input.phone.trim() || '—', requisitionId: input.requisitionId, source: input.source,
      stage: 'Applied', appliedOn: todayISO(), resumeName: input.resumeName || `${input.name.trim().replace(/\s+/g, '_')}_Resume.pdf`, rating: 0, skills: input.skills,
      currentCompany: input.currentCompany.trim() || '—', experienceYears: Number(input.experienceYears) || 0, expectedCtc: Number(input.expectedCtc) || 0,
      noticePeriodDays: Number(input.noticePeriodDays) || 0, currentLocation: input.currentLocation.trim() || '—', notes: [], parsed: input.parsed,
    };
    set((s) => ({
      candidates: [cand, ...s.candidates],
      auditLog: addAudit(s, 'create', 'Candidate', `Added candidate ${cand.name} (${id}) for ${req.title} via ${cand.source}`, { entityId: id }),
    }));
    return { ok: true, message: `${cand.name} added to the pipeline for ${req.title}.`, id };
  },

  moveCandidate: (id, stage, reason) => {
    const state = get();
    const cand = state.candidates.find((c) => c.id === id);
    if (!cand) return;
    if (stage === 'Hired') return;
    if (!state.recruitmentStages.includes(stage) && !['Rejected', 'Withdrawn'].includes(stage)) return;
    if (cand.stage === 'Hired') return;
    const req = state.requisitions.find((r) => r.id === cand.requisitionId);
    const actor = actorOf(state);
    const note = { date: todayISO(), by: actor.actorName, text: `Moved from ${cand.stage} to ${stage}${reason ? ` — ${reason}` : ''}` };
    const recruiterAcc = req ? accountForEmployee(state, req.recruiterId) : undefined;
    const notes = recruiterAcc && stage === 'Rejected' ? makeNotifications(state, [recruiterAcc.id], { title: 'Candidate rejected', message: `${cand.name} (${req?.title}) was rejected${reason ? `: ${reason}` : ''}.`, type: 'info', link: '/recruitment' }) : [];
    set((s) => ({
      candidates: s.candidates.map((c) => (c.id === id ? { ...c, stage, rejectedReason: stage === 'Rejected' || stage === 'Withdrawn' ? reason || c.rejectedReason : c.rejectedReason, notes: [...c.notes, note] } : c)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'update', 'Candidate', `Moved ${cand.name} (${id}) from ${cand.stage} to ${stage}`, { entityId: id }),
    }));
  },

  addCandidateNote: (id, text) => {
    const state = get();
    const cand = state.candidates.find((c) => c.id === id);
    if (!cand || !text.trim()) return;
    const actor = actorOf(state);
    set((s) => ({
      candidates: s.candidates.map((c) => (c.id === id ? { ...c, notes: [...c.notes, { date: todayISO(), by: actor.actorName, text: text.trim() }] } : c)),
    }));
  },

  scheduleInterview: (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!['super_admin', 'hr_admin', 'recruiter', 'manager'].includes(actor.actorRole)) return { ok: false, message: 'You do not have permission to schedule interviews.' };
    const cand = state.candidates.find((c) => c.id === input.candidateId);
    if (!cand) return { ok: false, message: 'Select a candidate.' };
    if (!input.round.trim() || !input.dateTime || !input.panelIds.length) return { ok: false, message: 'Add the round name, date and at least one panel member.' };
    const dt = new Date(input.dateTime);
    if (Number.isNaN(dt.getTime())) return { ok: false, message: 'Enter a valid date and time.' };
    const id = `INT-${String(nextNum(state.interviews, 'INT')).padStart(3, '0')}`;
    const interview: Interview = {
      id, candidateId: cand.id, requisitionId: cand.requisitionId, round: input.round.trim(), dateTime: dt.toISOString(), durationMins: input.durationMins || 60, mode: input.mode,
      meetingLink: input.mode === 'Video' ? input.meetingLink || 'https://meet.google.com/new' : undefined, panelIds: input.panelIds, status: 'Scheduled',
      calendarSynced: state.integrations.some((i) => i.id === 'INT-GCAL' && i.connected) || state.integrations.some((i) => i.id === 'INT-OUTLOOK' && i.connected),
    };
    const notifyIds = input.panelIds.map((pid) => accountForEmployee(state, pid)?.id || '').filter(Boolean);
    const notes = makeNotifications(state, notifyIds, { title: `Interview scheduled: ${cand.name}`, message: `${input.round} on ${dt.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}. Please submit your scorecard within 24 hours.`, type: 'info', link: '/recruitment?tab=interviews' });
    const moveStage = ['Applied', 'Screening'].includes(cand.stage);
    set((s) => ({
      interviews: [interview, ...s.interviews],
      candidates: moveStage ? s.candidates.map((c) => (c.id === cand.id ? { ...c, stage: 'Interview', notes: [...c.notes, { date: todayISO(), by: actor.actorName, text: `Moved from ${c.stage} to Interview (scheduled ${interview.round})` }] } : c)) : s.candidates,
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'Interview', `Scheduled ${interview.round} for ${cand.name} on ${dt.toLocaleString('en-IN')} with ${input.panelIds.length} panel member(s)`, { entityId: id }),
    }));
    return { ok: true, message: `Interview scheduled with ${cand.name}${interview.calendarSynced ? ' and synced to calendar' : ''}. Panel notified.` };
  },

  updateInterviewStatus: (id, status) => {
    set((s) => ({
      interviews: s.interviews.map((i) => (i.id === id ? { ...i, status } : i)),
      auditLog: addAudit(s, 'update', 'Interview', `Marked interview ${id} as ${status}`, { entityId: id }),
    }));
  },

  submitScorecard: (input) => {
    const state = get();
    const actor = actorOf(state);
    const emp = actor.employee;
    if (!emp) return { ok: false, message: 'No employee profile linked to this session.' };
    const cand = state.candidates.find((c) => c.id === input.candidateId);
    if (!cand) return { ok: false, message: 'Candidate not found.' };
    const values = Object.values(input.competencies);
    if (!values.length) return { ok: false, message: 'Rate at least one competency.' };
    const avg = Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
    const id = `SC-${String(nextNum(state.scorecards, 'SC')).padStart(3, '0')}`;
    const sc: Scorecard = { id, candidateId: cand.id, interviewId: input.interviewId || null, interviewerId: emp.id, competencies: input.competencies, strengths: input.strengths.trim(), concerns: input.concerns.trim(), recommendation: input.recommendation, submittedAt: new Date().toISOString() };
    const notes = input.recommendation === 'Strong No' || input.recommendation === 'No'
      ? [{ date: todayISO(), by: actor.actorName, text: `Scorecard submitted: ${input.recommendation}. ${input.concerns}` }]
      : [{ date: todayISO(), by: actor.actorName, text: `Scorecard submitted: ${input.recommendation} (avg ${avg}/5).` }];
    const req = state.requisitions.find((r) => r.id === cand.requisitionId);
    const recruiterAcc = req ? accountForEmployee(state, req.recruiterId) : undefined;
    const notifs = makeNotifications(state, recruiterAcc ? [recruiterAcc.id] : [], { title: `Scorecard submitted for ${cand.name}`, message: `${actor.actorName} rated ${cand.name} ${avg}/5 — recommendation: ${input.recommendation}.`, type: 'info', link: '/recruitment?tab=pipeline' });
    set((s) => ({
      scorecards: [sc, ...s.scorecards],
      candidates: s.candidates.map((c) => (c.id === cand.id ? { ...c, rating: avg, notes: [...c.notes, ...notes] } : c)),
      interviews: input.interviewId ? s.interviews.map((i) => (i.id === input.interviewId ? { ...i, status: 'Completed' } : i)) : s.interviews,
      notifications: [...notifs, ...s.notifications],
      auditLog: addAudit(s, 'create', 'Scorecard', `Submitted scorecard ${id} for ${cand.name} — ${input.recommendation} (${avg}/5)`, { entityId: id }),
    }));
    return { ok: true, message: `Scorecard submitted for ${cand.name}.` };
  },

  createOffer: (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!['super_admin', 'hr_admin', 'recruiter'].includes(actor.actorRole)) return { ok: false, message: 'You do not have permission to create offers.' };
    const cand = state.candidates.find((c) => c.id === input.candidateId);
    if (!cand) return { ok: false, message: 'Select a candidate.' };
    if (state.offers.some((o) => o.candidateId === cand.id && !['Declined', 'Expired'].includes(o.status))) return { ok: false, message: 'An active offer already exists for this candidate.' };
    if (!input.designation.trim()) return { ok: false, message: 'Enter the designation.' };
    if (!Number.isFinite(input.ctcAnnual) || input.ctcAnnual <= 0) return { ok: false, message: 'Enter a valid annual CTC.' };
    if (!input.joiningDate) return { ok: false, message: 'Select the joining date.' };
    const id = `OFF-${String(nextNum(state.offers, 'OFF')).padStart(3, '0')}`;
    const offer: Offer = {
      id, candidateId: cand.id, requisitionId: cand.requisitionId, designation: input.designation.trim(), ctcAnnual: input.ctcAnnual, joiningDate: input.joiningDate,
      status: 'Draft', createdOn: todayISO(), expiresOn: input.expiresOn || input.joiningDate, notes: input.notes?.trim(),
    };
    set((s) => ({
      offers: [offer, ...s.offers],
      candidates: s.candidates.map((c) => (c.id === cand.id ? { ...c, stage: 'Offer', notes: [...c.notes, { date: todayISO(), by: actor.actorName, text: `Offer ${id} drafted: ${offer.designation} at ₹${offer.ctcAnnual.toLocaleString('en-IN')} CTC.` }] } : c)),
      auditLog: addAudit(s, 'create', 'Offer', `Drafted offer ${id} for ${cand.name} — ${offer.designation} at ₹${offer.ctcAnnual.toLocaleString('en-IN')}`, { entityId: id }),
    }));
    return { ok: true, message: `Offer ${id} created as draft. Submit it for approval.`, id };
  },

  submitOfferForApproval: (id) => {
    const state = get();
    const offer = state.offers.find((o) => o.id === id);
    if (!offer) return { ok: false, message: 'Offer not found.' };
    if (offer.status !== 'Draft') return { ok: false, message: 'Only a draft offer can be submitted for approval.' };
    const approvers = accountsForRoles(state, ['hr_admin', 'executive']);
    const notes = makeNotifications(state, approvers.map((a) => a.id), { title: `Offer ${id} needs approval`, message: `Offer for ${state.candidates.find((c) => c.id === offer.candidateId)?.name || 'candidate'} (${offer.designation}, ₹${offer.ctcAnnual.toLocaleString('en-IN')}) is awaiting approval.`, type: 'approval', link: '/recruitment?tab=offers' });
    set((s) => ({
      offers: s.offers.map((o) => (o.id === id ? { ...o, status: 'Pending Approval' } : o)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'workflow', 'Offer', `Submitted offer ${id} for approval`, { entityId: id }),
    }));
    return { ok: true, message: 'Offer submitted for approval.' };
  },

  approveOffer: (id, decision, note) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin', 'executive'].includes(actor.actorRole)) return { ok: false, message: 'Only HR Admin, Executive or Super Admin can approve offers.' };
    const offer = state.offers.find((o) => o.id === id);
    if (!offer) return { ok: false, message: 'Offer not found.' };
    if (offer.status !== 'Pending Approval') return { ok: false, message: `This offer is ${offer.status.toLowerCase()}, not pending approval.` };
    if (decision === 'Rejected' && !note?.trim()) return { ok: false, message: 'Add a reason for rejecting the offer.' };
    const now = new Date().toISOString();
    const cand = state.candidates.find((c) => c.id === offer.candidateId);
    const req = state.requisitions.find((r) => r.id === offer.requisitionId);
    const recruiterAcc = req ? accountForEmployee(state, req.recruiterId) : undefined;
    const notes = makeNotifications(state, recruiterAcc ? [recruiterAcc.id] : [], {
      title: decision === 'Approved' ? `Offer ${id} approved` : `Offer ${id} rejected in approval`,
      message: decision === 'Approved' ? `${actor.actorName} approved the offer for ${cand?.name}. You can now send it to the candidate.` : `${actor.actorName} sent the offer back: ${note}`,
      type: decision === 'Approved' ? 'success' : 'warning', link: '/recruitment?tab=offers',
    });
    set((s) => ({
      offers: s.offers.map((o) => (o.id === id ? (decision === 'Approved' ? { ...o, status: 'Approved', approvedBy: actor.actorName, approvedAt: now } : { ...o, status: 'Draft', notes: `${o.notes || ''}\nApproval rejected by ${actor.actorName}: ${note}`.trim() }) : o)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, decision === 'Approved' ? 'approve' : 'reject', 'Offer', `${decision} offer ${id} for ${cand?.name || offer.candidateId}`, { entityId: id, after: note }),
    }));
    return { ok: true, message: decision === 'Approved' ? `Offer approved. Send it to ${cand?.name}.` : 'Offer sent back to the recruiter with your note.' };
  },

  sendOffer: (id) => {
    const state = get();
    const offer = state.offers.find((o) => o.id === id);
    if (!offer) return { ok: false, message: 'Offer not found.' };
    if (offer.status !== 'Approved') return { ok: false, message: 'The offer must be approved before it can be sent.' };
    const cand = state.candidates.find((c) => c.id === offer.candidateId);
    set((s) => ({
      offers: s.offers.map((o) => (o.id === id ? { ...o, status: 'Sent', sentAt: new Date().toISOString() } : o)),
      candidates: s.candidates.map((c) => (c.id === offer.candidateId ? { ...c, notes: [...c.notes, { date: todayISO(), by: actorOf(s).actorName, text: `Offer letter sent to ${c.email}. Valid until ${offer.expiresOn}.` }] } : c)),
      auditLog: addAudit(s, 'update', 'Offer', `Sent offer letter ${id} to ${cand?.name || offer.candidateId}`, { entityId: id }),
    }));
    return { ok: true, message: `Offer sent to ${cand?.name}. Use “Simulate response” when the candidate replies.` };
  },

  respondOffer: (id, accepted, note) => {
    const state = get();
    const offer = state.offers.find((o) => o.id === id);
    if (!offer) return { ok: false, message: 'Offer not found.' };
    if (offer.status !== 'Sent') return { ok: false, message: `Only a sent offer can receive a response (current: ${offer.status}).` };
    const cand = state.candidates.find((c) => c.id === offer.candidateId);
    const actor = actorOf(state);
    const now = new Date().toISOString();
    const notes = [
      { date: todayISO(), by: 'Candidate response', text: accepted ? `Offer accepted${note ? ` — ${note}` : ''}. Ready to convert to employee.` : `Offer declined${note ? ` — ${note}` : ''}.` },
    ];
    const recruiterAcc = accountForEmployee(state, state.requisitions.find((r) => r.id === offer.requisitionId)?.recruiterId || '');
    const notifs = makeNotifications(state, recruiterAcc ? [recruiterAcc.id] : [], {
      title: accepted ? `${cand?.name} accepted the offer` : `${cand?.name} declined the offer`,
      message: accepted ? `Convert ${cand?.name} to an employee to start pre-boarding. Joining date: ${offer.joiningDate}.` : `${cand?.name} declined the offer for ${offer.designation}.${note ? ` Note: ${note}` : ''}`,
      type: accepted ? 'success' : 'warning', link: '/recruitment?tab=offers',
    });
    set((s) => ({
      offers: s.offers.map((o) => (o.id === id ? { ...o, status: accepted ? 'Accepted' : 'Declined', respondedAt: now, notes: `${o.notes || ''}${note ? `\nCandidate note: ${note}` : ''}`.trim() } : o)),
      candidates: s.candidates.map((c) => (c.id === offer.candidateId ? { ...c, notes: [...c.notes, ...notes] } : c)),
      notifications: [...notifs, ...s.notifications],
      auditLog: addAudit(s, 'update', 'Offer', `${cand?.name} ${accepted ? 'accepted' : 'declined'} offer ${id}${note ? ` — ${note}` : ''}`, { entityId: id }),
    }));
    return { ok: true, message: accepted ? 'Offer marked as accepted. You can now convert the candidate to an employee.' : 'Offer marked as declined.' };
  },

  convertOfferToEmployee: (id) => {
    const state = get();
    const actor = actorOf(state);
    const offer = state.offers.find((o) => o.id === id);
    if (!offer) return { ok: false, message: 'Offer not found.' };
    if (offer.status !== 'Accepted') return { ok: false, message: 'Only an accepted offer can be converted to an employee record.' };
    if (offer.employeeId) return { ok: false, message: 'This offer has already been converted to an employee.' };
    const cand = state.candidates.find((c) => c.id === offer.candidateId);
    const req = state.requisitions.find((r) => r.id === offer.requisitionId);
    if (!cand || !req) return { ok: false, message: 'Candidate or requisition data is missing.' };
    if (state.employees.some((e) => e.email.toLowerCase() === cand.email.toLowerCase())) return { ok: false, message: 'An employee with this email already exists.' };
    const idNum = state.employees.reduce((m, e) => Math.max(m, Number(e.id.replace(/\D/g, '')) || 0), 0) + 1;
    const empId = `EMP-${String(idNum).padStart(4, '0')}`;
    const [first, ...rest] = cand.name.split(' ');
    const last = rest.join(' ') || '—';
    const dept = state.departments.find((d) => d.id === req.departmentId);
    const loc = state.locations.find((l) => l.id === req.locationId);
    const today = todayISO();
    const employee: Employee = {
      id: empId, firstName: first, lastName: last, email: cand.email, personalEmail: cand.email, phone: cand.phone, gender: 'Other', dob: '1995-01-01', bloodGroup: 'O+',
      maritalStatus: 'Single', nationality: 'Indian', status: 'Probation', departmentId: req.departmentId, designation: offer.designation,
      grade: offer.ctcAnnual >= 3500000 ? 'M4' : offer.ctcAnnual >= 1800000 ? 'P3' : offer.ctcAnnual >= 1000000 ? 'P2' : 'P1', locationId: req.locationId,
      legalEntityId: 'LE-IN', costCenterId: dept?.costCenter || 'CC-EXEC', managerId: req.hiringManagerId, employmentType: req.employmentType,
      workMode: req.locationId === 'LOC-REM' ? 'Remote' : 'Office', shiftId: ['DEPT-CS', 'DEPT-OPS'].includes(req.departmentId) ? 'SHIFT-MORN' : 'SHIFT-GEN',
      joinDate: offer.joiningDate, ctcAnnual: offer.ctcAnnual, address: '—', city: loc?.city || 'Bengaluru', state: '—', pincode: '—',
      emergencyName: 'Not provided', emergencyRelation: '—', emergencyPhone: '—', bankName: '—', bankAccount: '', bankIfsc: '—', pan: '', uan: '',
      education: [], certifications: [], skills: cand.skills, customFields: { 'Candidate ID': cand.id, 'Hiring Source': cand.source }, avatarHue: (idNum * 43 + 18) % 360, isManager: false,
    };
    let account: UserAccount | null = null;
    if (!state.accounts.some((a) => a.loginId.toLowerCase() === cand.email.toLowerCase())) {
      account = {
        id: `USR-${String(state.accounts.length + 1).padStart(3, '0')}`, employeeId: empId, role: 'employee', loginId: cand.email, failedAttempts: 0, mfaEnabled: false, active: true,
        notificationPrefs: { email: true, push: true, inApp: true, digest: false },
      };
    }
    const templateId = req.departmentId === 'DEPT-ENG' ? 'OT-2' : ['DEPT-SALES', 'DEPT-CS'].includes(req.departmentId) ? 'OT-3' : 'OT-1';
    const template = state.onboardingTemplates.find((t) => t.id === templateId) || state.onboardingTemplates[0];
    const recordId = `ONB-${String(state.onboardingRecords.reduce((m, r) => Math.max(m, Number(r.id.replace(/\D/g, '')) || 0), 0) + 1).padStart(3, '0')}`;
    const record: OnboardingRecord = {
      id: recordId, employeeId: empId, templateId: template.id, startDate: offer.joiningDate, buddyId: req.hiringManagerId,
      status: offer.joiningDate > today ? 'Pre-boarding' : 'In Progress', welcomeSent: false, createdAt: new Date().toISOString(), documentsUploaded: [],
      tasks: template.tasks.map((t) => ({ ...t, id: uid('ot'), completed: false, completedAt: undefined, signedBy: undefined })),
    };
    const recruiterAcc = accountForEmployee(state, req.recruiterId);
    const notes = makeNotifications(state, [recruiterAcc?.id || '', account?.id || ''], {
      title: account ? 'Welcome to NovaOrbit — complete your pre-boarding' : `Employee record created for ${cand.name}`,
      message: account ? `Your employee ID is ${empId}. Sign in with your email; an HR Admin will share your one-time PIN, then complete onboarding tasks and e-sign documents in My Workspace.` : `${cand.name} was converted from offer ${offer.id}.`,
      type: 'success', link: '/workspace',
    });
    const hiredAfter = state.candidates.filter((c) => c.requisitionId === req.id && c.stage === 'Hired').length + 1;
    const closeReq = hiredAfter >= req.openings;
    set((s) => ({
      employees: [...s.employees, employee],
      accounts: account ? [...s.accounts, account] : s.accounts,
      onboardingRecords: [record, ...s.onboardingRecords],
      offers: s.offers.map((o) => (o.id === id ? { ...o, onboardingRecordId: recordId, employeeId: empId } : o)),
      candidates: s.candidates.map((c) => (c.id === cand.id ? { ...c, stage: 'Hired', notes: [...c.notes, { date: today, by: actor.actorName, text: `Converted to employee ${empId}. Onboarding ${recordId} started (${record.status}).` }] } : c)),
      requisitions: s.requisitions.map((r) => (r.id === req.id && closeReq ? { ...r, status: 'Closed', published: { careerPage: false, linkedin: false, naukri: false, indeed: false } } : r)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'Employee', `Converted accepted offer ${offer.id} into employee ${empId} (${cand.name}) and started onboarding ${recordId}`, { entityId: recordId }),
    }));
    if (account) void get().ensureSecuritySeeded();
    return { ok: true, message: `${cand.name} converted to employee ${empId}. ${record.status} onboarding ${recordId} created.`, employeeId: empId };
  },

  sendCandidateMessage: (candidateIds, template, subject, body) => {
    const state = get();
    const actor = actorOf(state);
    if (!candidateIds.length) return;
    const log: CommLog = { id: uid('COMM'), candidateIds, template, subject, sentAt: new Date().toISOString(), sentBy: actor.actorId };
    set((s) => ({
      commLogs: [log, ...s.commLogs],
      candidates: s.candidates.map((c) => (candidateIds.includes(c.id) ? { ...c, notes: [...c.notes, { date: todayISO(), by: actor.actorName, text: `Message sent — ${template}: ${subject}` }] } : c)),
      auditLog: addAudit(s, 'update', 'CandidateCommunication', `Sent "${template}" to ${candidateIds.length} candidate(s)`, { after: subject }),
    }));
  },

  updateRecruitmentStages: (stages) => {
    const cleaned = stages.map((s) => s.trim()).filter(Boolean);
    if (cleaned.length < 3) return;
    set((s) => ({
      recruitmentStages: cleaned,
      auditLog: addAudit(s, 'update', 'RecruitmentStages', `Updated pipeline stages: ${cleaned.join(' → ')}`),
    }));
  },
});
