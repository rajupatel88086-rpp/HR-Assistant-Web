import type { StateCreator } from 'zustand';
import type { AppStore } from './types';
import type { Course, Feedback, Goal, OneOnOne, PIP, Review, ReviewCycle, SuccessionPlan, Survey } from '../types';
import { addDays, todayISO, uid } from '../lib/utils';
import { accountForEmployee, accountsForRoles, actorOf, makeAudit, makeNotifications } from './helpers';

export interface GrowSlice {
  saveGoal: (input: { id?: string; title: string; description: string; type: Goal['type']; ownerId: string; parentGoalId: string | null; cycle: string; target: string; unit: string; dueDate: string; weight: number }) => { ok: boolean; message: string; id?: string };
  addGoalCheckIn: (goalId: string, progress: number, note: string) => { ok: boolean; message: string };
  submitReview: (reviewId: string, ratings: Record<string, number>, strengths: string, improvements: string) => { ok: boolean; message: string };
  acknowledgeReview: (reviewId: string) => void;
  calibrateReview: (reviewId: string, rating: number) => void;
  createReviewCycle: (input: { name: string; type: ReviewCycle['type']; startDate: string; endDate: string; dueDate: string; includeSelf: boolean; includePeer: boolean; includeManager: boolean; include360: boolean }) => { ok: boolean; message: string; id?: string };
  updateReviewCycleStatus: (id: string, status: ReviewCycle['status']) => void;
  addFeedback: (input: { toId: string; type: Feedback['type']; message: string; visibility: Feedback['visibility'] }) => { ok: boolean; message: string };
  toggleFeedbackLike: (id: string) => void;
  saveOneOnOne: (input: { id?: string; employeeId: string; date: string; agenda: string; notes: string }) => { ok: boolean; message: string; id?: string };
  addOneOnOneAction: (oneOnOneId: string, text: string, dueDate?: string) => void;
  toggleOneOnOneAction: (oneOnOneId: string, actionId: string) => void;
  savePIP: (input: { employeeId: string; startDate: string; endDate: string; concerns: string; expectations: string }) => { ok: boolean; message: string; id?: string };
  updatePIPStatus: (id: string, status: PIP['status'], note?: string) => void;
  createSurvey: (input: { title: string; description: string; type: Survey['type']; anonymous: boolean; questions: string[]; audienceDept: string | 'all'; endDate: string }) => { ok: boolean; message: string; id?: string };
  changeSurveyStatus: (id: string, status: Survey['status']) => void;
  submitSurveyResponse: (surveyId: string, answers: Record<string, string | number>) => { ok: boolean; message: string };
  enrollInCourse: (courseId: string, employeeIds: string[]) => { ok: boolean; message: string };
  updateEnrollmentProgress: (enrollmentId: string, progress: number) => { ok: boolean; message: string };
  assignMandatoryTraining: () => { ok: boolean; message: string; added: number };
  saveCourse: (course: Course) => void;
  updateSuccessionPlan: (plan: SuccessionPlan) => void;
}

function addAudit(s: AppStore, action: Parameters<typeof makeAudit>[1], entity: string, description: string, extra?: Parameters<typeof makeAudit>[4]) {
  return [makeAudit(s, action, entity, description, extra), ...s.auditLog];
}
function nextNum(list: { id: string }[], prefix: string) {
  return list.reduce((m, x) => Math.max(m, Number(x.id.replace(/\D/g, '')) || 0), 0) + 1;
}
function avgRating(ratings: Record<string, number>) {
  const vals = Object.values(ratings).filter((v) => Number.isFinite(v));
  if (!vals.length) return 0;
  return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
}

export const createGrowSlice: StateCreator<AppStore, [], [], GrowSlice> = (set, get) => ({
  saveGoal: (input) => {
    const state = get();
    const actor = actorOf(state);
    const owner = state.employees.find((e) => e.id === input.ownerId);
    if (!actor.employee || !owner) return { ok: false, message: 'Select a valid goal owner.' };
    const canManage = ['hr_admin', 'super_admin'].includes(actor.actorRole) || actor.actorId === input.ownerId || (!!owner && owner.managerId === actor.actorId);
    if (!canManage) return { ok: false, message: 'You can only create goals for yourself or your direct reports.' };
    if (!input.title.trim()) return { ok: false, message: 'Add a goal title.' };
    if (!input.target.trim()) return { ok: false, message: 'Add a measurable target.' };
    if (!input.dueDate) return { ok: false, message: 'Select a due date.' };
    const existing = input.id ? state.goals.find((g) => g.id === input.id) : undefined;
    if (existing) {
      if (actor.actorId !== existing.ownerId && !['hr_admin', 'super_admin'].includes(actor.actorRole) && (!owner || owner.managerId !== actor.actorId)) return { ok: false, message: 'You do not have permission to edit this goal.' };
      set((s) => ({
        goals: s.goals.map((g) => (g.id === existing.id ? { ...g, ...input, id: existing.id } : g)),
        auditLog: addAudit(s, 'update', 'Goal', `Updated goal "${input.title}"`, { entityId: existing.id }),
      }));
      return { ok: true, message: 'Goal updated.', id: existing.id };
    }
    const id = `GOAL-${String(nextNum(state.goals, 'GOAL')).padStart(3, '0')}`;
    const goal: Goal = { ...input, id, title: input.title.trim(), target: input.target.trim(), progress: 0, status: 'On Track', checkIns: [], description: input.description.trim(), parentGoalId: input.parentGoalId || null };
    set((s) => ({
      goals: [goal, ...s.goals],
      auditLog: addAudit(s, 'create', 'Goal', `Created ${goal.type} "${goal.title}" for ${owner.firstName} ${owner.lastName} (weight ${goal.weight}%)`, { entityId: id }),
    }));
    return { ok: true, message: 'Goal created. Add a check-in to update progress.', id };
  },

  addGoalCheckIn: (goalId, progress, note) => {
    const state = get();
    const actor = actorOf(state);
    const goal = state.goals.find((g) => g.id === goalId);
    if (!goal) return { ok: false, message: 'Goal not found.' };
    const owner = state.employees.find((e) => e.id === goal.ownerId);
    const allowed = ['hr_admin', 'super_admin'].includes(actor.actorRole) || actor.actorId === goal.ownerId || owner?.managerId === actor.actorId;
    if (!allowed) return { ok: false, message: 'You cannot update this goal.' };
    if (!note.trim()) return { ok: false, message: 'Add a short check-in note.' };
    const p = Math.max(0, Math.min(100, Math.round(progress)));
    const status: Goal['status'] = p >= 100 ? 'Completed' : p < 40 ? 'Off Track' : p < 60 && goal.type === 'OKR' ? 'At Risk' : goal.status === 'Completed' ? 'On Track' : goal.status;
    const update = [...goal.checkIns, { date: todayISO(), progress: p, note: note.trim(), by: actor.actorName }];
    const ownerAcc = accountForEmployee(state, goal.ownerId);
    const notes = actor.actorId !== goal.ownerId ? makeNotifications(state, ownerAcc ? [ownerAcc.id] : [], { title: 'New check-in on your goal', message: `${actor.actorName} added a check-in on "${goal.title}" — now at ${p}%.`, type: 'info', link: '/performance' }) : [];
    set((s) => ({
      goals: s.goals.map((g) => (g.id === goalId ? { ...g, progress: p, status, checkIns: update } : g)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'update', 'Goal', `Added check-in on goal "${goal.title}" — progress ${p}%`, { entityId: goalId }),
    }));
    return { ok: true, message: `Check-in saved. Progress is now ${p}%.` };
  },

  submitReview: (reviewId, ratings, strengths, improvements) => {
    const state = get();
    const actor = actorOf(state);
    const review = state.reviews.find((r) => r.id === reviewId);
    if (!review) return { ok: false, message: 'Review not found.' };
    if (review.reviewerId !== actor.actorId && !['hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'Only the assigned reviewer can submit this review.' };
    if (!Object.keys(ratings).length) return { ok: false, message: 'Rate at least one competency.' };
    const overall = avgRating(ratings);
    const updated: Review = { ...review, ratings, overall, strengths: strengths.trim(), improvements: improvements.trim(), status: 'Submitted', submittedAt: new Date().toISOString() };
    const empAcc = review.type === 'Manager' ? accountForEmployee(state, review.employeeId) : undefined;
    const notes = review.type === 'Manager' && empAcc ? makeNotifications(state, [empAcc.id], { title: 'Your manager review is ready', message: `Your manager review for ${state.reviewCycles.find((c) => c.id === review.cycleId)?.name} is available. Please review and acknowledge it.`, type: 'info', link: '/performance?tab=reviews' }) : [];
    set((s) => ({
      reviews: s.reviews.map((r) => (r.id === reviewId ? updated : r)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'update', 'Review', `Submitted ${review.type.toLowerCase()} review for ${review.employeeId} — overall ${overall}/5`, { entityId: reviewId }),
    }));
    return { ok: true, message: 'Review submitted. Overall rating: ' + overall + '/5.' };
  },

  acknowledgeReview: (reviewId) => {
    const state = get();
    const actor = actorOf(state);
    const review = state.reviews.find((r) => r.id === reviewId);
    if (!review || review.employeeId !== actor.actorId || review.status !== 'Submitted') return;
    set((s) => ({
      reviews: s.reviews.map((r) => (r.id === reviewId ? { ...r, status: 'Acknowledged' } : r)),
      auditLog: addAudit(s, 'update', 'Review', `Acknowledged manager review for ${review.cycleId}`, { entityId: reviewId }),
    }));
  },

  calibrateReview: (reviewId, rating) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin'].includes(actor.actorRole)) return;
    const review = state.reviews.find((r) => r.id === reviewId);
    if (!review) return;
    const val = Math.max(1, Math.min(5, Math.round(rating * 10) / 10));
    set((s) => ({
      reviews: s.reviews.map((r) => (r.id === reviewId ? { ...r, calibratedRating: val } : r)),
      auditLog: addAudit(s, 'approve', 'Calibration', `Calibrated overall rating for ${review.employeeId} from ${review.overall} to ${val}`, { entityId: reviewId }),
    }));
  },

  createReviewCycle: (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'Only HR Admin or Super Admin can create a review cycle.' };
    if (!input.name.trim()) return { ok: false, message: 'Add a cycle name.' };
    if (!input.dueDate) return { ok: false, message: 'Select a due date.' };
    const id = `RWC-${nextNum(state.reviewCycles, 'RWC')}`;
    const cycle: ReviewCycle = { ...input, id, name: input.name.trim(), status: 'Active' };
    const active = state.employees.filter((e) => e.status !== 'Terminated');
    const newReviews: Review[] = [];
    active.forEach((emp) => {
      if (input.includeSelf) newReviews.push({ id: uid('RV'), cycleId: id, employeeId: emp.id, reviewerId: emp.id, type: 'Self', status: 'Pending', ratings: {}, overall: 0, strengths: '', improvements: '' });
      if (input.includeManager && emp.managerId) newReviews.push({ id: uid('RV'), cycleId: id, employeeId: emp.id, reviewerId: emp.managerId, type: 'Manager', status: 'Pending', ratings: {}, overall: 0, strengths: '', improvements: '' });
    });
    const accs = accountsForRoles(state, ['employee', 'manager', 'hr_admin', 'super_admin', 'executive']);
    const notes = makeNotifications(state, accs.map((a) => a.id), { title: `New review cycle: ${cycle.name}`, message: `Reviews are now open. Complete your self-review by ${input.dueDate}.`, type: 'info', link: '/performance?tab=reviews' });
    set((s) => ({
      reviewCycles: [cycle, ...s.reviewCycles],
      reviews: [...newReviews, ...s.reviews],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'ReviewCycle', `Launched review cycle "${cycle.name}" with ${newReviews.length} review tasks`, { entityId: id }),
    }));
    return { ok: true, message: `Review cycle "${cycle.name}" launched with ${newReviews.length} review tasks.`, id };
  },

  updateReviewCycleStatus: (id, status) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin'].includes(actor.actorRole)) return;
    const cycle = state.reviewCycles.find((c) => c.id === id);
    if (!cycle) return;
    set((s) => ({
      reviewCycles: s.reviewCycles.map((c) => (c.id === id ? { ...c, status } : c)),
      auditLog: addAudit(s, 'update', 'ReviewCycle', `Moved review cycle "${cycle.name}" to ${status}`, { entityId: id }),
    }));
  },

  addFeedback: (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!actor.employee) return { ok: false, message: 'No employee profile linked to this session.' };
    const to = state.employees.find((e) => e.id === input.toId);
    if (!to) return { ok: false, message: 'Select a colleague.' };
    if (!input.message.trim()) return { ok: false, message: 'Write your feedback message.' };
    const fb: Feedback = { id: uid('FB'), fromId: actor.actorId, toId: input.toId, type: input.type, message: input.message.trim(), visibility: input.visibility, date: new Date().toISOString(), likes: [] };
    const toAcc = accountForEmployee(state, input.toId);
    const notes = makeNotifications(state, toAcc ? [toAcc.id] : [], { title: `New ${input.type.toLowerCase()} from ${actor.actorName}`, message: input.message.trim().slice(0, 140), type: 'success', link: '/performance?tab=feedback' });
    set((s) => ({
      feedback: [fb, ...s.feedback],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'Feedback', `${actor.actorName} shared ${input.type.toLowerCase()} with ${to.firstName} ${to.lastName}`, { entityId: fb.id }),
    }));
    return { ok: true, message: 'Feedback shared with your colleague.' };
  },

  toggleFeedbackLike: (id) => {
    const state = get();
    const actor = actorOf(state);
    if (!actor.employee) return;
    set((s) => ({
      feedback: s.feedback.map((f) => (f.id === id ? { ...f, likes: f.likes.includes(actor.actorId) ? f.likes.filter((x) => x !== actor.actorId) : [...f.likes, actor.actorId] } : f)),
    }));
  },

  saveOneOnOne: (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!actor.employee) return { ok: false, message: 'No employee profile linked to this session.' };
    const existing = input.id ? state.oneOnOnes.find((o) => o.id === input.id) : undefined;
    if (existing) {
      if (existing.managerId !== actor.actorId && existing.employeeId !== actor.actorId && !['hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'You cannot edit this 1:1.' };
      set((s) => ({
        oneOnOnes: s.oneOnOnes.map((o) => (o.id === existing.id ? { ...o, date: input.date, agenda: input.agenda, notes: input.notes, status: input.notes.trim() ? 'Completed' : o.status } : o)),
        auditLog: addAudit(s, 'update', 'OneOnOne', `Updated 1:1 notes for ${existing.employeeId}`, { entityId: existing.id }),
      }));
      return { ok: true, message: '1:1 notes saved.', id: existing.id };
    }
    const emp = state.employees.find((e) => e.id === input.employeeId);
    if (!emp) return { ok: false, message: 'Select a team member.' };
    if (emp.managerId !== actor.actorId && !['hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'You can schedule 1:1s only with your direct reports.' };
    const id = uid('OOO');
    const ooo: OneOnOne = { id, managerId: actor.actorId, employeeId: input.employeeId, date: input.date || todayISO(), agenda: input.agenda, notes: input.notes, actionItems: [], status: input.notes.trim() ? 'Completed' : 'Scheduled' };
    const empAcc = accountForEmployee(state, input.employeeId);
    const notes = makeNotifications(state, empAcc ? [empAcc.id] : [], { title: '1:1 scheduled with your manager', message: `${actor.actorName} scheduled a 1:1 on ${ooo.date}. Agenda: ${ooo.agenda || 'To be decided'}`, type: 'info', link: '/performance?tab=feedback' });
    set((s) => ({
      oneOnOnes: [ooo, ...s.oneOnOnes],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'OneOnOne', `Scheduled 1:1 with ${emp.firstName} ${emp.lastName} on ${ooo.date}`, { entityId: id }),
    }));
    return { ok: true, message: '1:1 scheduled.', id };
  },

  addOneOnOneAction: (oneOnOneId, text, dueDate) => {
    if (!text.trim()) return;
    set((s) => ({
      oneOnOnes: s.oneOnOnes.map((o) => (o.id === oneOnOneId ? { ...o, actionItems: [...o.actionItems, { id: uid('OOO-A'), text: text.trim(), done: false, dueDate }] } : o)),
    }));
  },

  toggleOneOnOneAction: (oneOnOneId, actionId) => {
    set((s) => ({
      oneOnOnes: s.oneOnOnes.map((o) => (o.id === oneOnOneId ? { ...o, actionItems: o.actionItems.map((a) => (a.id === actionId ? { ...a, done: !a.done } : a)) } : o)),
    }));
  },

  savePIP: (input) => {
    const state = get();
    const actor = actorOf(state);
    const emp = state.employees.find((e) => e.id === input.employeeId);
    if (!emp) return { ok: false, message: 'Select an employee.' };
    if (actor.actorId !== emp.managerId && !['hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'Only the reporting manager or HR can start a PIP.' };
    if (!input.concerns.trim() || !input.expectations.trim()) return { ok: false, message: 'Add the performance concerns and measurable expectations.' };
    if (input.endDate <= input.startDate) return { ok: false, message: 'The PIP end date must be after the start date.' };
    const id = `PIP-${String(nextNum(state.pips, 'PIP')).padStart(3, '0')}`;
    const pip: PIP = { id, employeeId: input.employeeId, managerId: emp.managerId || actor.actorId, startDate: input.startDate, endDate: input.endDate, concerns: input.concerns.trim(), expectations: input.expectations.trim(), status: 'Active', checkIns: [] };
    const empAcc = accountForEmployee(state, input.employeeId);
    const notes = makeNotifications(state, empAcc ? [empAcc.id] : [], { title: 'Performance Improvement Plan started', message: `A 1:1 with ${actor.actorName} has been scheduled to discuss a structured improvement plan from ${input.startDate} to ${input.endDate}.`, type: 'warning', link: '/performance?tab=calibration' });
    set((s) => ({
      pips: [pip, ...s.pips],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'PIP', `Started PIP ${id} for ${emp.firstName} ${emp.lastName} (${input.startDate} → ${input.endDate})`, { entityId: id }),
    }));
    return { ok: true, message: `PIP ${id} created with weekly check-ins.`, id };
  },

  updatePIPStatus: (id, status, note) => {
    const state = get();
    const actor = actorOf(state);
    const pip = state.pips.find((p) => p.id === id);
    if (!pip) return;
    if (actor.actorId !== pip.managerId && !['hr_admin', 'super_admin'].includes(actor.actorRole)) return;
    const empAcc = accountForEmployee(state, pip.employeeId);
    const notes = makeNotifications(state, empAcc ? [empAcc.id] : [], { title: `PIP status updated: ${status}`, message: `Your Performance Improvement Plan status is now "${status}".${note ? ` Note: ${note}` : ''}`, type: 'warning', link: '/performance?tab=calibration' });
    set((s) => ({
      pips: s.pips.map((p) => (p.id === id ? { ...p, status, checkIns: note?.trim() ? [...p.checkIns, { date: todayISO(), note: note.trim(), by: actor.actorName }] : p.checkIns } : p)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'update', 'PIP', `Updated PIP ${id} status to ${status}`, { entityId: id }),
    }));
  },

  createSurvey: (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'Only HR Admin or Super Admin can create surveys.' };
    if (!input.title.trim()) return { ok: false, message: 'Add a survey title.' };
    const qs = input.questions.map((q) => q.trim()).filter(Boolean);
    if (qs.length < 2) return { ok: false, message: 'Add at least two questions (for example, one eNPS question and one rating question).' };
    const id = `SURV-${String(nextNum(state.surveys, 'SURV')).padStart(3, '0')}`;
    const survey: Survey = {
      id, title: input.title.trim(), description: input.description.trim(), type: input.type, anonymous: input.anonymous, status: 'Draft', startDate: todayISO(), endDate: input.endDate || addDays(todayISO(), 14),
      audienceDept: input.audienceDept, questions: qs.map((text, i) => ({ id: `q${i + 1}`, text, type: input.type === 'eNPS' && i === 0 ? 'eNPS' : input.type === 'eNPS' && i === qs.length - 1 ? 'Text' : 'Rating' })), responses: [],
    };
    set((s) => ({
      surveys: [survey, ...s.surveys],
      auditLog: addAudit(s, 'create', 'Survey', `Created ${survey.type} survey "${survey.title}" with ${qs.length} questions`, { entityId: id }),
    }));
    return { ok: true, message: 'Survey created as draft. Activate it when you are ready to collect responses.', id };
  },

  changeSurveyStatus: (id, status) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin'].includes(actor.actorRole)) return;
    const survey = state.surveys.find((s) => s.id === id);
    if (!survey) return;
    const notes = status === 'Active' ? makeNotifications(state, accountsForRoles(state, ['employee', 'manager', 'hr_admin', 'super_admin', 'executive']).map((a) => a.id), { title: `Survey open: ${survey.title}`, message: `Share your feedback${survey.anonymous ? ' anonymously' : ''} before ${survey.endDate}. It takes about 2 minutes.`, type: 'info', link: '/performance?tab=surveys' }) : [];
    set((s) => ({
      surveys: s.surveys.map((x) => (x.id === id ? { ...x, status } : x)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'update', 'Survey', `Changed survey "${survey.title}" status to ${status}`, { entityId: id }),
    }));
  },

  submitSurveyResponse: (surveyId, answers) => {
    const state = get();
    const survey = state.surveys.find((s) => s.id === surveyId);
    if (!survey) return { ok: false, message: 'Survey not found.' };
    if (survey.status !== 'Active') return { ok: false, message: 'This survey is not accepting responses.' };
    const answered = Object.values(answers).filter((v) => v !== '' && v !== undefined && v !== null).length;
    if (!answered) return { ok: false, message: 'Answer at least one question before submitting.' };
    set((s) => ({
      surveys: s.surveys.map((sv) => (sv.id === surveyId ? { ...sv, responses: [...sv.responses, { id: uid('SR'), answers, submittedAt: new Date().toISOString() }] } : sv)),
      auditLog: addAudit(s, 'create', 'SurveyResponse', `Survey response submitted for "${survey.title}"${survey.anonymous ? ' (anonymous)' : ''}`, { entityId: surveyId }),
    }));
    return { ok: true, message: 'Thank you — your response has been recorded.' };
  },

  enrollInCourse: (courseId, employeeIds) => {
    const state = get();
    const actor = actorOf(state);
    if (!['super_admin', 'hr_admin', 'manager'].includes(actor.actorRole)) return { ok: false, message: 'Only HR or managers can assign training.' };
    const course = state.courses.find((c) => c.id === courseId);
    if (!course || !employeeIds.length) return { ok: false, message: 'Select a course and at least one employee.' };
    let added = 0;
    const newEnrollments = [...state.enrollments];
    for (const empId of employeeIds) {
      if (state.enrollments.some((e) => e.courseId === courseId && e.employeeId === empId)) continue;
      newEnrollments.push({ id: `ENR-${courseId}-${empId}-${Math.random().toString(36).slice(2, 6)}`, courseId, employeeId: empId, status: 'Assigned', progress: 0, dueDate: addDays(todayISO(), 21) });
      added++;
    }
    const accIds = employeeIds.map((id) => accountForEmployee(state, id)?.id || '').filter(Boolean);
    const notes = makeNotifications(state, accIds, { title: `Training assigned: ${course.title}`, message: `${actor.actorName} assigned you "${course.title}" (${course.durationMins} min). Complete it by ${addDays(todayISO(), 21)}.`, type: 'info', link: '/learning' });
    set((s) => ({
      enrollments: newEnrollments,
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'TrainingAssignment', `Assigned "${course.title}" to ${added} employee(s)`, { entityId: courseId }),
    }));
    return { ok: true, message: added ? `Assigned "${course.title}" to ${added} employee(s).` : 'All selected employees are already enrolled in this course.' };
  },

  updateEnrollmentProgress: (enrollmentId, progress) => {
    const state = get();
    const actor = actorOf(state);
    const en = state.enrollments.find((e) => e.id === enrollmentId);
    if (!en) return { ok: false, message: 'Enrollment not found.' };
    if (en.employeeId !== actor.actorId && !['hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'You can only update your own learning progress.' };
    const course = state.courses.find((c) => c.id === en.courseId);
    const p = Math.max(0, Math.min(100, Math.round(progress)));
    const completed = p >= 100;
    const updated = {
      ...en, progress: p, status: completed ? ('Completed' as const) : ('In Progress' as const),
      completedAt: completed ? new Date().toISOString() : undefined,
      certificateId: completed && course?.hasCertificate ? en.certificateId || `CERT-${course.id}-${en.employeeId}` : undefined,
      score: completed ? en.score || 88 : en.score,
    };
    set((s) => ({
      enrollments: s.enrollments.map((e) => (e.id === enrollmentId ? updated : e)),
      auditLog: completed ? addAudit(s, 'update', 'Training', `${actor.actorName} completed "${course?.title}" and earned a certificate`, { entityId: enrollmentId }) : s.auditLog,
    }));
    return { ok: true, message: completed ? `Course completed!${course?.hasCertificate ? ' Certificate generated.' : ''}` : `Progress saved at ${p}%.` };
  },

  assignMandatoryTraining: () => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'Only HR Admin or Super Admin can run mandatory assignment.', added: 0 };
    const mandatory = state.courses.filter((c) => c.mandatory);
    const active = state.employees.filter((e) => e.status !== 'Terminated');
    const due = addDays(todayISO(), 14);
    const added: typeof state.enrollments = [];
    for (const course of mandatory) {
      for (const emp of active) {
        if (state.enrollments.some((e) => e.courseId === course.id && e.employeeId === emp.id) || added.some((e) => e.courseId === course.id && e.employeeId === emp.id)) continue;
        added.push({ id: uid('ENR'), courseId: course.id, employeeId: emp.id, status: 'Assigned', progress: 0, dueDate: due });
      }
    }
    if (added.length) {
      const accs = accountsForRoles(state, ['employee', 'manager']);
      const notes = makeNotifications(state, accs.map((a) => a.id), { title: 'Mandatory training assigned', message: `${mandatory.length} mandatory courses are due by ${due}. Please complete them from Learning → My Learning.`, type: 'warning', link: '/learning' });
      set((s) => ({
        enrollments: [...added, ...s.enrollments],
        notifications: [...notes, ...s.notifications],
        auditLog: addAudit(s, 'workflow', 'TrainingAssignment', `Auto-assigned mandatory training to ${active.length} employees (${added.length} new enrollments)`, {}),
      }));
    }
    return { ok: true, message: added.length ? `${added.length} new mandatory enrollments created for ${active.length} employees.` : 'All employees already have the mandatory courses assigned.', added: added.length };
  },

  saveCourse: (course) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin'].includes(actor.actorRole)) return;
    const exists = state.courses.some((c) => c.id === course.id);
    const item = { ...course, id: course.id || uid('CRS') };
    set((s) => ({
      courses: exists ? s.courses.map((c) => (c.id === item.id ? item : c)) : [...s.courses, item],
      auditLog: addAudit(s, exists ? 'update' : 'create', 'Course', `${exists ? 'Updated' : 'Added'} course "${item.title}" (${item.provider})`, { entityId: item.id }),
    }));
  },

  updateSuccessionPlan: (plan) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin'].includes(actor.actorRole) && actor.actorRole !== 'executive') return;
    const exists = state.successionPlans.some((p) => p.id === plan.id);
    set((s) => ({
      successionPlans: exists ? s.successionPlans.map((p) => (p.id === plan.id ? plan : p)) : [...s.successionPlans, plan],
      auditLog: addAudit(s, 'update', 'SuccessionPlan', `Updated succession plan for ${plan.roleTitle}`, { entityId: plan.id }),
    }));
  },
});
