import type { StateCreator } from 'zustand';
import type { AppStore } from './types';
import type { Announcement, ComplianceItem, ConsentRecord, GrievanceCase, HelpdeskTicket, PolicyDoc } from '../types';
import { addDays, diffDays, todayISO, uid } from '../lib/utils';
import { accountForEmployee, accountsForRoles, actorOf, makeAudit, makeNotifications } from './helpers';

export interface EngageSlice {
  publishAnnouncement: (input: { title: string; body: string; category: Announcement['category']; audienceDept: string | 'all'; audienceLocation: string | 'all'; pinned: boolean }) => { ok: boolean; message: string };
  toggleAnnouncementPin: (id: string) => void;
  markAnnouncementRead: (id: string) => void;
  reactAnnouncement: (id: string, emoji: string) => void;
  publishPolicy: (input: { title: string; category: PolicyDoc['category']; version: string; effectiveDate: string; content: string; requiresAck: boolean }) => { ok: boolean; message: string; id?: string };
  ackPolicy: (id: string) => { ok: boolean; message: string };
  createTicket: (input: { subject: string; category: HelpdeskTicket['category']; description: string; priority: HelpdeskTicket['priority'] }) => { ok: boolean; message: string; id?: string };
  replyTicket: (id: string, message: string, internal?: boolean) => { ok: boolean; message: string };
  updateTicketStatus: (id: string, status: HelpdeskTicket['status']) => void;
  rateTicket: (id: string, rating: number) => void;
  submitAnonymousFeedback: (message: string) => { ok: boolean; message: string };
  addComplianceItem: (input: { title: string; category: ComplianceItem['category']; dueDate: string; ownerId: string; recurrence: ComplianceItem['recurrence']; notes: string }) => { ok: boolean; message: string; id?: string };
  markComplianceCompleted: (id: string) => void;
  createGrievanceCase: (input: { type: GrievanceCase['type']; title: string; description: string; anonymous: boolean; severity: GrievanceCase['severity'] }) => { ok: boolean; message: string; id?: string };
  updateCaseStatus: (id: string, status: GrievanceCase['status'], note?: string, resolution?: string) => { ok: boolean; message: string };
  updateConsent: (employeeId: string, patch: Partial<Pick<ConsentRecord, 'analytics' | 'marketing'>>) => void;
  requestDataAction: (employeeId: string, action: 'erasure' | 'correction') => void;
  processDataRequest: (employeeId: string, type: 'erasure' | 'correction') => void;
}

function addAudit(s: AppStore, action: Parameters<typeof makeAudit>[1], entity: string, description: string, extra?: Parameters<typeof makeAudit>[4], actor?: Parameters<typeof makeAudit>[5]) {
  return [makeAudit(s, action, entity, description, extra, actor), ...s.auditLog];
}
function nextNum(list: { id: string }[], prefix: string) {
  return list.reduce((m, x) => Math.max(m, Number(x.id.replace(/\D/g, '')) || 0), 0) + 1;
}

function ticketSlaHours(priority: HelpdeskTicket['priority']) {
  return priority === 'Urgent' ? 4 : priority === 'High' ? 8 : priority === 'Medium' ? 24 : 48;
}

export const createEngageSlice: StateCreator<AppStore, [], [], EngageSlice> = (set, get) => ({
  publishAnnouncement: (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin', 'executive'].includes(actor.actorRole)) return { ok: false, message: 'Only HR, Executives or Super Admin can publish announcements.' };
    if (!input.title.trim() || !input.body.trim()) return { ok: false, message: 'Add a title and message.' };
    const id = `ANN-${String(nextNum(state.announcements, 'ANN')).padStart(3, '0')}`;
    const item: Announcement = {
      id, title: input.title.trim(), body: input.body.trim(), category: input.category, audienceDept: input.audienceDept, audienceLocation: input.audienceLocation,
      authorId: actor.actorId, publishedAt: new Date().toISOString(), pinned: input.pinned, readBy: [actor.actorId], reactions: [],
    };
    const targets = state.accounts.filter((a) => {
      if (!a.active) return false;
      const emp = state.employees.find((e) => e.id === a.employeeId);
      if (!emp) return false;
      return (input.audienceDept === 'all' || emp.departmentId === input.audienceDept) && (input.audienceLocation === 'all' || emp.locationId === input.audienceLocation);
    });
    const notes = makeNotifications(state, targets.map((a) => a.id), { title: `New announcement: ${item.title}`, message: item.body.replace(/\n+/g, ' ').slice(0, 150), type: input.category === 'Alert' ? 'warning' : 'info', link: '/announcements' });
    set((s) => ({
      announcements: [item, ...s.announcements],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'Announcement', `Published announcement "${item.title}" to ${input.audienceDept === 'all' ? 'all departments' : input.audienceDept}`, { entityId: id }),
    }));
    return { ok: true, message: `Announcement published and sent to ${targets.length} employee${targets.length === 1 ? '' : 's'}.` };
  },

  toggleAnnouncementPin: (id) => {
    const state = get();
    if (!['hr_admin', 'super_admin', 'executive'].includes(actorOf(state).actorRole)) return;
    set((s) => ({
      announcements: s.announcements.map((a) => (a.id === id ? { ...a, pinned: !a.pinned } : a)),
      auditLog: addAudit(s, 'update', 'Announcement', `Toggled pin for announcement ${id}`, { entityId: id }),
    }));
  },

  markAnnouncementRead: (id) => {
    const actor = actorOf(get());
    if (!actor.employee) return;
    set((s) => ({
      announcements: s.announcements.map((a) => (a.id === id && !a.readBy.includes(actor.actorId) ? { ...a, readBy: [...a.readBy, actor.actorId] } : a)),
    }));
  },

  reactAnnouncement: (id, emoji) => {
    const actor = actorOf(get());
    if (!actor.employee) return;
    set((s) => ({
      announcements: s.announcements.map((a) => {
        if (a.id !== id) return a;
        const has = a.reactions.find((r) => r.emoji === emoji);
        if (!has) return { ...a, reactions: [...a.reactions, { emoji, userIds: [actor.actorId] }] };
        return { ...a, reactions: a.reactions.map((r) => (r.emoji === emoji ? { ...r, userIds: r.userIds.includes(actor.actorId) ? r.userIds.filter((u) => u !== actor.actorId) : [...r.userIds, actor.actorId] } : r)) };
      }),
    }));
  },

  publishPolicy: (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'Only HR Admin or Super Admin can publish policies.' };
    if (!input.title.trim() || !input.content.trim() || !input.version.trim()) return { ok: false, message: 'Add the policy title, version and content.' };
    const id = `POL-${String(nextNum(state.policies, 'POL')).padStart(3, '0')}`;
    const item: PolicyDoc = {
      id, title: input.title.trim(), category: input.category, version: input.version.trim(), effectiveDate: input.effectiveDate || todayISO(), content: input.content.trim(), requiresAck: input.requiresAck,
      ackedBy: [actor.actorId], fileName: `${input.title.trim().replace(/[^A-Za-z0-9]+/g, '_')}_${input.version.trim()}.pdf`, ownerId: actor.actorId, updatedAt: new Date().toISOString(),
    };
    const notes = makeNotifications(state, state.accounts.filter((a) => a.active).map((a) => a.id), {
      title: `Policy published: ${item.title} ${item.version}`, message: item.requiresAck ? 'Please read and acknowledge the updated policy from the Policy Library.' : 'The updated policy is now available in the Policy Library.', type: 'info', link: '/announcements?tab=policies',
    });
    set((s) => ({
      policies: [item, ...s.policies],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'Policy', `Published "${item.title}" ${item.version}${item.requiresAck ? ' with acknowledgement required' : ''}`, { entityId: id }),
    }));
    return { ok: true, message: `Policy "${item.title}" ${item.version} published. All employees notified.` };
  },

  ackPolicy: (id) => {
    const state = get();
    const actor = actorOf(state);
    if (!actor.employee) return { ok: false, message: 'No employee profile linked to this session.' };
    const policy = state.policies.find((p) => p.id === id);
    if (!policy) return { ok: false, message: 'Policy not found.' };
    if (policy.ackedBy.includes(actor.actorId)) return { ok: false, message: 'You have already acknowledged this policy.' };
    set((s) => ({
      policies: s.policies.map((p) => (p.id === id ? { ...p, ackedBy: [...p.ackedBy, actor.actorId] } : p)),
      auditLog: addAudit(s, 'update', 'PolicyAcknowledgement', `${actor.actorName} acknowledged "${policy.title}" ${policy.version}`, { entityId: id }),
    }));
    return { ok: true, message: `Acknowledged ${policy.title} ${policy.version}.` };
  },

  createTicket: (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!actor.employee) return { ok: false, message: 'No employee profile linked to this session.' };
    if (!input.subject.trim() || !input.description.trim()) return { ok: false, message: 'Add a subject and description.' };
    const id = `TKT-${1000 + nextNum(state.tickets, 'TKT')}`;
    const now = Date.now();
    const assigneeByCategory: Record<HelpdeskTicket['category'], string> = {
      Payroll: state.employees[16].id, 'IT Access': state.employees[1].id, Benefits: state.employees[14].id, Documents: state.employees[14].id, Leave: state.employees[14].id, Policy: state.employees[2].id, Other: state.employees[2].id,
    };
    const assignedTo = assigneeByCategory[input.category];
    const ticket: HelpdeskTicket = {
      id, subject: input.subject.trim(), category: input.category, description: input.description.trim(), priority: input.priority, status: 'Open', createdAt: new Date(now).toISOString(),
      slaDueAt: new Date(now + ticketSlaHours(input.priority) * 3600000).toISOString(), assignedTo, requesterId: actor.actorId, replies: [],
    };
    const agentAcc = accountForEmployee(state, assignedTo);
    const notes = makeNotifications(state, agentAcc ? [agentAcc.id] : [], { title: `New ${input.priority.toLowerCase()} priority ticket: ${ticket.subject}`, message: `${actor.actorName} raised ${id}. SLA target: ${ticketSlaHours(input.priority)} hours.`, type: 'approval', link: '/helpdesk' });
    set((s) => ({
      tickets: [ticket, ...s.tickets],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'HelpdeskTicket', `${actor.actorName} raised helpdesk ticket ${id} (${input.category}, ${input.priority})`, { entityId: id }),
    }));
    return { ok: true, message: `Ticket ${id} created. The ${input.category} team will respond within ${ticketSlaHours(input.priority)} hours.`, id };
  },

  replyTicket: (id, message, internal = false) => {
    const state = get();
    const actor = actorOf(state);
    if (!actor.employee) return { ok: false, message: 'No employee profile linked to this session.' };
    const ticket = state.tickets.find((t) => t.id === id);
    if (!ticket) return { ok: false, message: 'Ticket not found.' };
    if (!message.trim()) return { ok: false, message: 'Write a message.' };
    if (ticket.status === 'Closed') return { ok: false, message: 'This ticket is closed. Raise a new ticket if you need more help.' };
    const isAgent = ticket.assignedTo === actor.actorId || ['hr_admin', 'super_admin', 'payroll_officer'].includes(actor.actorRole);
    if (internal && !isAgent) return { ok: false, message: 'Only the support team can add internal notes.' };
    const reply = { id: uid('REP'), authorId: actor.actorId, message: message.trim(), at: new Date().toISOString(), internal };
    const status: HelpdeskTicket['status'] = ticket.status === 'Open' && isAgent ? 'In Progress' : ticket.status;
    const requesterAcc = ticket.requesterId === 'ANONYMOUS' ? undefined : accountForEmployee(state, ticket.requesterId);
    const agentAcc = ticket.assignedTo ? accountForEmployee(state, ticket.assignedTo) : undefined;
    const target = isAgent ? (requesterAcc ? [requesterAcc.id] : []) : ticket.requesterId === 'ANONYMOUS' ? [] : agentAcc ? [agentAcc.id] : [];
    const notes = makeNotifications(state, target, { title: isAgent ? `Support replied to ${id}` : `New reply on ${id}`, message: `${message.trim().slice(0, 140)}`, type: 'info', link: '/helpdesk' });
    set((s) => ({
      tickets: s.tickets.map((t) => (t.id === id ? { ...t, replies: [...t.replies, reply], status } : t)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'update', 'HelpdeskTicket', `${internal ? 'Internal note' : 'Reply'} added to ticket ${id} by ${actor.actorName}`, { entityId: id }),
    }));
    return { ok: true, message: internal ? 'Internal note added.' : 'Reply sent.' };
  },

  updateTicketStatus: (id, status) => {
    const state = get();
    const actor = actorOf(state);
    const ticket = state.tickets.find((t) => t.id === id);
    if (!ticket) return;
    const isAgent = ticket.assignedTo === actor.actorId || ['hr_admin', 'super_admin', 'payroll_officer'].includes(actor.actorRole);
    if (!isAgent) return;
    const requesterAcc = ticket.requesterId === 'ANONYMOUS' ? undefined : accountForEmployee(state, ticket.requesterId);
    const notes = makeNotifications(state, requesterAcc ? [requesterAcc.id] : [], {
      title: `Ticket ${id} is now ${status}`, message: status === 'Resolved' ? 'Your issue has been marked as resolved. Please rate your support experience.' : `Your helpdesk ticket status changed to ${status}.`, type: status === 'Resolved' ? 'success' : 'info', link: '/helpdesk',
    });
    set((s) => ({
      tickets: s.tickets.map((t) => (t.id === id ? { ...t, status } : t)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, status === 'Resolved' ? 'approve' : 'update', 'HelpdeskTicket', `Changed ticket ${id} status to ${status}`, { entityId: id }),
    }));
  },

  rateTicket: (id, rating) => {
    const actor = actorOf(get());
    set((s) => ({
      tickets: s.tickets.map((t) => (t.id === id && t.requesterId === actor.actorId ? { ...t, rating, status: 'Closed' } : t)),
      auditLog: addAudit(s, 'update', 'HelpdeskTicket', `Closed ticket ${id} with a ${rating}-star rating`, { entityId: id }),
    }));
  },

  submitAnonymousFeedback: (message) => {
    const state = get();
    if (!message.trim()) return { ok: false, message: 'Write your feedback before sending.' };
    const id = `TKT-${1000 + nextNum(state.tickets, 'TKT')}`;
    const now = Date.now();
    const assignee = state.employees[2].id;
    const ticket: HelpdeskTicket = {
      id, subject: 'Anonymous feedback', category: 'Other', description: message.trim(), priority: 'Low', status: 'Open', createdAt: new Date(now).toISOString(),
      slaDueAt: new Date(now + 48 * 3600000).toISOString(), assignedTo: assignee, requesterId: 'ANONYMOUS', replies: [],
    };
    const agentAcc = accountForEmployee(state, assignee);
    const notes = makeNotifications(state, agentAcc ? [agentAcc.id] : [], { title: 'New anonymous feedback received', message: 'An employee shared anonymous feedback through the Helpdesk feedback box.', type: 'info', link: '/helpdesk' });
    set((s) => ({
      tickets: [ticket, ...s.tickets],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'AnonymousFeedback', `Anonymous feedback ${id} submitted`, { entityId: id }, { actorId: 'ANONYMOUS', actorName: 'Anonymous', actorRole: 'anonymous' }),
    }));
    return { ok: true, message: 'Feedback sent anonymously. Thank you for speaking up.' };
  },

  addComplianceItem: (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin', 'payroll_officer'].includes(actor.actorRole)) return { ok: false, message: 'You do not have permission to add compliance items.' };
    if (!input.title.trim() || !input.dueDate) return { ok: false, message: 'Add a title and due date.' };
    const days = diffDays(todayISO(), input.dueDate);
    const status: ComplianceItem['status'] = days < 0 ? 'Overdue' : days <= 7 ? 'Due Soon' : 'Upcoming';
    const id = `COMP-${String(nextNum(state.complianceItems, 'COMP')).padStart(3, '0')}`;
    const item: ComplianceItem = { id, title: input.title.trim(), category: input.category, dueDate: input.dueDate, ownerId: input.ownerId || actor.actorId, status, notes: input.notes.trim(), recurrence: input.recurrence };
    const ownerAcc = accountForEmployee(state, item.ownerId);
    const notes = makeNotifications(state, ownerAcc ? [ownerAcc.id] : [], { title: `Compliance task assigned: ${item.title}`, message: `Due ${input.dueDate}. Category: ${item.category}.`, type: 'warning', link: '/compliance' });
    set((s) => ({
      complianceItems: [item, ...s.complianceItems],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'ComplianceItem', `Added compliance item "${item.title}" due ${item.dueDate}`, { entityId: id }),
    }));
    return { ok: true, message: 'Compliance item added to the calendar.', id };
  },

  markComplianceCompleted: (id) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin', 'payroll_officer'].includes(actor.actorRole)) return;
    const item = state.complianceItems.find((c) => c.id === id);
    if (!item) return;
    const next: ComplianceItem['status'] = item.status === 'Completed' ? (diffDays(todayISO(), item.dueDate) < 0 ? 'Overdue' : 'Upcoming') : 'Completed';
    set((s) => ({
      complianceItems: s.complianceItems.map((c) => (c.id === id ? { ...c, status: next } : c)),
      auditLog: addAudit(s, next === 'Completed' ? 'approve' : 'update', 'ComplianceItem', `${next === 'Completed' ? 'Completed' : 'Reopened'} compliance item "${item.title}"`, { entityId: id }),
    }));
  },

  createGrievanceCase: (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'Only HR Admin or Super Admin can open a restricted case.' };
    if (!input.title.trim() || !input.description.trim()) return { ok: false, message: 'Add a title and description.' };
    const id = `CASE-${String(nextNum(state.grievanceCases, 'CASE')).padStart(3, '0')}`;
    const assignedIdx = input.type === 'Whistleblower' ? 7 : 2;
    const assignedTo = state.employees[assignedIdx].id;
    const now = new Date().toISOString();
    const item: GrievanceCase = {
      id, type: input.type, title: input.title.trim(), description: input.description.trim(), anonymous: input.anonymous, reporterId: input.anonymous ? null : actor.actorId,
      assignedTo, severity: input.severity, status: 'Open', createdAt: now, updatedAt: now, timeline: [{ date: now, note: 'Case opened under restricted access. Acknowledgement recorded.', by: actor.actorName }],
    };
    set((s) => ({
      grievanceCases: [item, ...s.grievanceCases],
      auditLog: addAudit(s, 'security', 'GrievanceCase', `Restricted ${input.type} case ${id} opened (severity: ${input.severity})`, { entityId: id }),
    }));
    return { ok: true, message: `Case ${id} opened. Access is restricted to the assigned investigator and HR Admin.`, id };
  },

  updateCaseStatus: (id, status, note, resolution) => {
    const state = get();
    const actor = actorOf(state);
    const item = state.grievanceCases.find((c) => c.id === id);
    if (!item) return { ok: false, message: 'Case not found.' };
    const allowed = ['hr_admin', 'super_admin'].includes(actor.actorRole) || actor.actorId === item.assignedTo;
    if (!allowed) return { ok: false, message: 'You do not have access to this restricted case.' };
    if ((status === 'Resolved' || status === 'Closed') && !(resolution || item.resolution || note || '').trim()) return { ok: false, message: 'Add a resolution summary before resolving or closing the case.' };
    const now = new Date().toISOString();
    const timeline = [...item.timeline, { date: now, note: note?.trim() || `Status changed to ${status}.`, by: actor.actorName }];
    set((s) => ({
      grievanceCases: s.grievanceCases.map((c) => (c.id === id ? { ...c, status, resolution: resolution?.trim() || c.resolution, updatedAt: now, timeline } : c)),
      auditLog: addAudit(s, 'security', 'GrievanceCase', `Restricted case ${id} moved to ${status}`, { entityId: id }),
    }));
    return { ok: true, message: `Case ${id} moved to ${status}. Timeline updated.` };
  },

  updateConsent: (employeeId, patch) => {
    const state = get();
    const actor = actorOf(state);
    if (actor.actorId !== employeeId && !['hr_admin', 'super_admin'].includes(actor.actorRole)) return;
    const updatedAt = new Date().toISOString();
    set((s) => ({
      consents: s.consents.some((c) => c.employeeId === employeeId)
        ? s.consents.map((c) => (c.employeeId === employeeId ? { ...c, ...patch, updatedAt } : c))
        : [...s.consents, { employeeId, essential: true, payroll: true, analytics: patch.analytics ?? false, marketing: patch.marketing ?? false, updatedAt }],
      auditLog: addAudit(s, 'update', 'Consent', `Updated data-processing consent for ${employeeId}: ${Object.entries(patch).map(([k, v]) => `${k}=${v ? 'yes' : 'no'}`).join(', ')}`, { entityId: employeeId }),
    }));
  },

  requestDataAction: (employeeId, action) => {
    const state = get();
    const actor = actorOf(state);
    if (actor.actorId !== employeeId && !['hr_admin', 'super_admin'].includes(actor.actorRole)) return;
    const hrAccs = accountsForRoles(state, ['hr_admin']);
    const notes = makeNotifications(state, hrAccs.map((a) => a.id), { title: `Data ${action} request received`, message: `${employeeId} submitted a data ${action} request. Acknowledge within 72 hours and complete within 30 days.`, type: 'approval', link: '/compliance?tab=consent' });
    set((s) => ({
      consents: s.consents.map((c) => (c.employeeId === employeeId ? (action === 'erasure' ? { ...c, erasureRequested: 'Pending', updatedAt: new Date().toISOString() } : { ...c, correctionRequested: true, updatedAt: new Date().toISOString() }) : c)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'security', 'DataSubjectRequest', `${action === 'erasure' ? 'Erasure' : 'Correction'} request submitted for ${employeeId}`, { entityId: employeeId }),
    }));
  },

  processDataRequest: (employeeId, type) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin'].includes(actor.actorRole)) return;
    const empAcc = accountForEmployee(state, employeeId);
    const notes = makeNotifications(state, empAcc ? [empAcc.id] : [], { title: `Data ${type} request completed`, message: type === 'erasure' ? 'Your erasure request is completed for data with no legal retention obligation. Payroll and tax records are retained as required by law.' : 'Your correction request is completed. Your personal records have been updated.', type: 'success', link: '/workspace' });
    set((s) => ({
      consents: s.consents.map((c) => (c.employeeId === employeeId ? (type === 'erasure' ? { ...c, erasureRequested: 'Completed', analytics: false, marketing: false, updatedAt: new Date().toISOString() } : { ...c, correctionRequested: false, updatedAt: new Date().toISOString() }) : c)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'security', 'DataSubjectRequest', `Completed ${type} request for ${employeeId}`, { entityId: employeeId }),
    }));
  },
});
