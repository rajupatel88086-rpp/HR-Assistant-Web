import type { StateCreator } from 'zustand';
import type { AppStore } from './types';
import type {
  AttendanceRecord,
  Holiday,
  LeaveBalance,
  LeaveLedgerEntry,
  LeaveRequest,
  RosterEntry,
  ShiftSwapRequest,
  TimesheetEntry,
} from '../types';
import { addDays, hoursBetween, parseISO, startOfWeek, todayISO, uid, workingDaysBetween } from '../lib/utils';
import { accountForEmployee, accountsForRoles, actorOf, makeAudit, makeNotifications, nowTime, sameDayISO } from './helpers';
import { shifts } from '../data/seed/attendance';

export interface ApplyLeaveInput {
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  startHalf?: 'First Half' | 'Second Half';
  endHalf?: 'First Half' | 'Second Half';
  hours?: number;
  reason: string;
  contactDuringLeave?: string;
}

export interface TimeSlice {
  applyLeave: (input: ApplyLeaveInput) => { ok: boolean; message: string };
  approveLeave: (id: string, note?: string) => { ok: boolean; message: string };
  rejectLeave: (id: string, note: string) => { ok: boolean; message: string };
  cancelLeave: (id: string) => { ok: boolean; message: string };
  modifyLeave: (id: string, input: { startDate: string; endDate: string; reason: string }) => { ok: boolean; message: string };
  escalateLeave: (id: string) => void;
  runAutomations: () => void;
  clockIn: () => { ok: boolean; message: string };
  clockOut: () => { ok: boolean; message: string };
  addRegularization: (input: { date: string; requestedIn: string; requestedOut: string; reason: string }) => { ok: boolean; message: string };
  reviewRegularization: (id: string, decision: 'Approved' | 'Rejected') => void;
  createTimesheet: (input: { weekStart: string; project: string; task: string; mon: number; tue: number; wed: number; thu: number; fri: number }, submit: boolean) => void;
  submitTimesheet: (id: string) => void;
  reviewTimesheet: (id: string, decision: 'Approved' | 'Rejected') => void;
  requestShiftSwap: (input: { partnerId: string; date: string; toShiftId: string; reason: string }) => { ok: boolean; message: string };
  reviewShiftSwap: (id: string, decision: 'Approved' | 'Rejected') => void;
  addHoliday: (input: { name: string; date: string; type: Holiday['type']; locations: string[] | 'all' }) => void;
}

const shiftIdByLabel: Record<string, string> = { General: 'SHIFT-GEN', Morning: 'SHIFT-MORN', Evening: 'SHIFT-EVE', Night: 'SHIFT-NIGHT' };
const shiftLabelById: Record<string, RosterEntry['days'][number]> = { 'SHIFT-GEN': 'General', 'SHIFT-MORN': 'Morning', 'SHIFT-EVE': 'Evening', 'SHIFT-NIGHT': 'Night' };

function addAudit(s: AppStore, action: Parameters<typeof makeAudit>[1], entity: string, description: string, extra?: Parameters<typeof makeAudit>[4]) {
  return [makeAudit(s, action, entity, description, extra), ...s.auditLog];
}

function holidayDates(state: AppStore) {
  return state.holidays.map((h) => h.date);
}

function leaveDuration(state: AppStore, input: { startDate: string; endDate: string; startHalf?: string; endHalf?: string; hours?: number }) {
  if (input.hours && input.hours > 0) return Math.round((Math.min(8, input.hours) / 8) * 100) / 100;
  if (!input.startDate || !input.endDate || input.endDate < input.startDate) return 0;
  let days = workingDaysBetween(input.startDate, input.endDate, holidayDates(state));
  if (days <= 0) return 0;
  if (input.startHalf) days -= 0.5;
  if (input.endHalf && input.endDate !== input.startDate) days -= 0.5;
  else if (input.endHalf && input.endDate === input.startDate && !input.startHalf) days -= 0.5;
  return Math.max(0, days);
}

function teamConflict(state: AppStore, employeeId: string, startDate: string, endDate: string) {
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp || !emp.managerId) return { count: 0, threshold: 3, peers: [] as string[] };
  const peers = state.employees.filter((e) => e.managerId === emp.managerId && e.id !== employeeId && e.status !== 'Terminated');
  const threshold = Math.max(2, Math.ceil(peers.length * 0.2));
  const onLeave = state.leaveRequests.filter(
    (r) => r.employeeId !== employeeId && peers.some((p) => p.id === r.employeeId) && r.status === 'Approved' && r.startDate <= endDate && startDate <= r.endDate
  );
  const names = [...new Set(onLeave.map((r) => peers.find((p) => p.id === r.employeeId)?.firstName || 'Teammate'))];
  return { count: names.length, threshold, peers: names };
}

export const createTimeSlice: StateCreator<AppStore, [], [], TimeSlice> = (set, get) => ({
  applyLeave: (input) => {
    const state = get();
    const actor = actorOf(state);
    const emp = actor.employee;
    if (!emp) return { ok: false, message: 'No employee profile is linked to this session.' };
    const type = state.leaveTypes.find((t) => t.id === input.leaveTypeId);
    if (!type) return { ok: false, message: 'Select a valid leave type.' };
    if (input.hours && input.hours > 0) {
      if (!type.allowHourly) return { ok: false, message: `${type.name} does not support hourly leave.` };
      if (input.hours > 8) return { ok: false, message: 'Hourly leave cannot exceed 8 hours.' };
      input.startDate = input.startDate || todayISO();
      input.endDate = input.startDate;
      if (input.startDate < todayISO()) return { ok: false, message: 'Hourly leave cannot be applied for a past date.' };
    }
    if (!input.startDate || !input.endDate) return { ok: false, message: 'Select the leave dates.' };
    if (input.endDate < input.startDate) return { ok: false, message: 'End date cannot be before the start date.' };
    if (input.startDate < todayISO()) return { ok: false, message: 'You cannot apply for leave in the past. Use attendance regularisation instead.' };
    if (!input.reason.trim()) return { ok: false, message: 'Please add a reason for your leave.' };
    if ((input.startHalf || input.endHalf) && !type.allowHalfDay) return { ok: false, message: `${type.name} does not support half-day leave.` };
    const duration = leaveDuration(state, input);
    if (duration <= 0) return { ok: false, message: 'The selected dates contain no working days. Pick dates from Monday to Friday, excluding holidays.' };

    const bal = state.leaveBalances.find((b) => b.employeeId === emp.id && b.leaveTypeId === type.id);
    const available = bal ? bal.accrued + bal.carriedForward + bal.adjustment - bal.used : type.annualQuota;
    if (type.id !== 'LT-UL' && duration > available) {
      return { ok: false, message: `Insufficient ${type.name} balance. Available: ${Math.max(0, available)} day(s), requested: ${duration} day(s). You can apply for Unpaid Leave for the shortfall.` };
    }
    if (!['LT-ML', 'LT-PL', 'LT-BL'].includes(type.id)) {
      const conflict = teamConflict(state, emp.id, input.startDate, input.endDate);
      if (conflict.count >= conflict.threshold) {
        return { ok: false, message: `Team leave threshold reached: ${conflict.peers.join(', ')} already have approved leave on these dates (limit ${conflict.threshold} for your team). Please choose other dates or speak to your manager.` };
      }
    }

    const id = `LR-${String(state.leaveRequests.reduce((m, r) => Math.max(m, Number(r.id.replace(/\D/g, '')) || 0), 0) + 1).padStart(3, '0')}`;
    const manager = state.employees.find((e) => e.id === emp.managerId);
    const req: LeaveRequest = {
      id, employeeId: emp.id, leaveTypeId: type.id, startDate: input.startDate, endDate: input.endDate,
      startHalf: input.startHalf, endHalf: input.endHalf, hours: input.hours, durationDays: duration,
      reason: input.reason.trim(), status: manager ? 'Pending Manager' : 'Pending HR',
      appliedAt: new Date().toISOString(), managerId: emp.managerId, contactDuringLeave: input.contactDuringLeave || emp.phone,
    };
    const managerAcc = manager ? accountForEmployee(state, manager.id) : undefined;
    const hrAccs = accountsForRoles(state, ['hr_admin']);
    const notes = makeNotifications(state, req.status === 'Pending HR' ? hrAccs.map((a) => a.id) : managerAcc ? [managerAcc.id] : hrAccs.map((a) => a.id), {
      title: req.status === 'Pending HR' ? 'Leave request awaiting HR validation' : 'New leave request for approval',
      message: `${emp.firstName} ${emp.lastName} applied for ${duration} day(s) of ${type.name} (${input.startDate} to ${input.endDate}).`,
      type: 'approval', link: '/leave',
    });

    set((s) => ({
      leaveRequests: [req, ...s.leaveRequests],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'LeaveRequest', `${emp.firstName} ${emp.lastName} applied for ${duration} day(s) of ${type.name} (${req.id})`, { entityId: id }),
    }));
    return { ok: true, message: `${type.name} request ${id} submitted${manager ? ' to your manager' : ' to HR'} for approval.` };
  },

  approveLeave: (id, note) => {
    const state = get();
    const actor = actorOf(state);
    const req = state.leaveRequests.find((r) => r.id === id);
    if (!req) return { ok: false, message: 'Leave request not found.' };
    const isHr = ['hr_admin', 'super_admin'].includes(actor.actorRole);
    const isManager = actor.actorId === req.managerId;
    const emp = state.employees.find((e) => e.id === req.employeeId);
    const type = state.leaveTypes.find((t) => t.id === req.leaveTypeId);
    const now = new Date().toISOString();
    const empAcc = accountForEmployee(state, req.employeeId);
    let notes: ReturnType<typeof makeNotifications> = [];
    let auditDesc = '';
    let updated: LeaveRequest;
    let nextBalances = state.leaveBalances;
    let nextLedger = state.leaveLedger;

    if (req.status === 'Pending Manager') {
      if (!isManager && !isHr) return { ok: false, message: 'Only the reporting manager or HR can approve this request.' };
      updated = {
        ...req, status: 'Pending HR', escalated: false,
        managerAction: { by: actor.actorName, at: now, note: note || (isManager ? 'Approved by reporting manager.' : 'Manager step completed by HR on behalf of the reporting manager.') },
      };
      const hrAccs = isHr ? [] : accountsForRoles(state, ['hr_admin']);
      notes = makeNotifications(state, hrAccs.map((a) => a.id), {
        title: 'Leave request needs HR validation', message: `${emp?.firstName} ${emp?.lastName}'s ${type?.name} request (${id}) was approved by the manager and now needs HR validation.`, type: 'approval', link: '/leave',
      });
      auditDesc = `Manager approval recorded for ${id}; moved to HR validation`;
    } else if (req.status === 'Pending HR') {
      if (!isHr) return { ok: false, message: 'Only an HR Admin or Super Admin can complete HR validation.' };
      const bal = state.leaveBalances.find((b) => b.employeeId === req.employeeId && b.leaveTypeId === req.leaveTypeId);
      if (type && type.id !== 'LT-UL') {
        if (bal) {
          const newUsed = Math.round((bal.used + req.durationDays) * 100) / 100;
          nextBalances = state.leaveBalances.map((b) => (b.id === bal.id ? { ...b, used: newUsed } : b));
          const balanceAfter = bal.accrued + bal.carriedForward + bal.adjustment - newUsed;
          const entry: LeaveLedgerEntry = {
            id: uid('LED'), employeeId: req.employeeId, leaveTypeId: req.leaveTypeId, date: req.endDate,
            description: `Leave approved (${req.id}) — ${req.durationDays} day${req.durationDays === 1 ? '' : 's'}`, delta: -req.durationDays, balanceAfter: Math.round(balanceAfter * 100) / 100,
          };
          nextLedger = [entry, ...nextLedger];
        }
      }
      updated = { ...req, status: 'Approved', hrAction: { by: actor.actorName, at: now, note: note || 'Balance and policy checked. Approved.' } };
      notes = makeNotifications(state, empAcc ? [empAcc.id] : [], {
        title: 'Leave request approved', message: `Your ${type?.name} request (${id}) from ${req.startDate} to ${req.endDate} is approved.`, type: 'success', link: '/leave',
      });
      auditDesc = `Approved ${type?.name} request ${id} for ${emp?.firstName} ${emp?.lastName} (${req.durationDays} day(s))`;
    } else {
      return { ok: false, message: `This request is already ${req.status.toLowerCase()}.` };
    }

    set((s) => ({
      leaveRequests: s.leaveRequests.map((r) => (r.id === id ? updated : r)),
      leaveBalances: nextBalances,
      leaveLedger: nextLedger,
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'approve', 'LeaveRequest', auditDesc, { entityId: id }),
    }));
    return { ok: true, message: updated.status === 'Approved' ? 'Leave approved. Balance and ledger updated.' : 'Manager approval recorded. Request moved to HR for validation.' };
  },

  rejectLeave: (id, note) => {
    const state = get();
    const actor = actorOf(state);
    const req = state.leaveRequests.find((r) => r.id === id);
    if (!req) return { ok: false, message: 'Leave request not found.' };
    const isHr = ['hr_admin', 'super_admin'].includes(actor.actorRole);
    const isManager = actor.actorId === req.managerId;
    const now = new Date().toISOString();
    if (req.status === 'Pending Manager' && !isManager && !isHr) return { ok: false, message: 'Only the reporting manager or HR can reject this request.' };
    if (req.status === 'Pending HR' && !isHr) return { ok: false, message: 'Only HR can reject a request at the HR validation stage.' };
    if (!['Pending Manager', 'Pending HR'].includes(req.status)) return { ok: false, message: `This request is already ${req.status.toLowerCase()}.` };
    const updated: LeaveRequest = {
      ...req, status: 'Rejected',
      managerAction: req.status === 'Pending Manager' ? { by: actor.actorName, at: now, note: note || 'Rejected by manager.' } : req.managerAction,
      hrAction: req.status === 'Pending HR' ? { by: actor.actorName, at: now, note: note || 'Rejected by HR.' } : req.hrAction,
    };
    const empAcc = accountForEmployee(state, req.employeeId);
    const notes = makeNotifications(state, empAcc ? [empAcc.id] : [], {
      title: 'Leave request rejected', message: `Your leave request ${id} was rejected. Reason: ${note || 'Not specified'}.`, type: 'warning', link: '/leave',
    });
    set((s) => ({
      leaveRequests: s.leaveRequests.map((r) => (r.id === id ? updated : r)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'reject', 'LeaveRequest', `Rejected leave request ${id}`, { entityId: id, after: note }),
    }));
    return { ok: true, message: 'Leave request rejected. The employee has been notified.' };
  },

  cancelLeave: (id) => {
    const state = get();
    const actor = actorOf(state);
    const req = state.leaveRequests.find((r) => r.id === id);
    if (!req) return { ok: false, message: 'Leave request not found.' };
    const isHr = ['hr_admin', 'super_admin'].includes(actor.actorRole);
    if (req.employeeId !== actor.actorId && !isHr) return { ok: false, message: 'You can only cancel your own leave requests.' };
    if (['Cancelled', 'Rejected'].includes(req.status)) return { ok: false, message: `This request is already ${req.status.toLowerCase()}.` };
    let balances = state.leaveBalances;
    let ledger = state.leaveLedger;
    if (req.status === 'Approved' && req.leaveTypeId !== 'LT-UL') {
      const bal = state.leaveBalances.find((b) => b.employeeId === req.employeeId && b.leaveTypeId === req.leaveTypeId);
      if (bal) {
        const newUsed = Math.max(0, Math.round((bal.used - req.durationDays) * 100) / 100);
        balances = state.leaveBalances.map((b) => (b.id === bal.id ? { ...b, used: newUsed } : b));
        const balanceAfter = bal.accrued + bal.carriedForward + bal.adjustment - newUsed;
        ledger = [{ id: uid('LED'), employeeId: req.employeeId, leaveTypeId: req.leaveTypeId, date: todayISO(), description: `Cancelled approved leave (${req.id}) — ${req.durationDays} day(s) returned to balance`, delta: req.durationDays, balanceAfter: Math.round(balanceAfter * 100) / 100 }, ...ledger];
      }
    }
    set((s) => ({
      leaveRequests: s.leaveRequests.map((r) => (r.id === id ? { ...r, status: 'Cancelled' } : r)),
      leaveBalances: balances,
      leaveLedger: ledger,
      auditLog: addAudit(s, 'update', 'LeaveRequest', `Cancelled leave request ${id}${req.status === 'Approved' ? ' and restored balance' : ''}`, { entityId: id }),
    }));
    return { ok: true, message: req.status === 'Approved' ? 'Approved leave cancelled and balance restored.' : 'Leave request cancelled.' };
  },

  modifyLeave: (id, input) => {
    const state = get();
    const actor = actorOf(state);
    const req = state.leaveRequests.find((r) => r.id === id);
    if (!req) return { ok: false, message: 'Leave request not found.' };
    if (req.employeeId !== actor.actorId) return { ok: false, message: 'You can only modify your own requests.' };
    if (req.status !== 'Pending Manager') return { ok: false, message: 'Only requests pending with your manager can be modified. Cancel an approved request and apply again.' };
    const type = state.leaveTypes.find((t) => t.id === req.leaveTypeId);
    if (!type) return { ok: false, message: 'Leave type not found.' };
    if (input.startDate < todayISO()) return { ok: false, message: 'The new start date cannot be in the past.' };
    if (input.endDate < input.startDate) return { ok: false, message: 'End date cannot be before the start date.' };
    const duration = leaveDuration(state, { startDate: input.startDate, endDate: input.endDate, hours: req.hours });
    if (duration <= 0) return { ok: false, message: 'The new dates contain no working days.' };
    const bal = state.leaveBalances.find((b) => b.employeeId === req.employeeId && b.leaveTypeId === type.id);
    const available = bal ? bal.accrued + bal.carriedForward + bal.adjustment - bal.used : type.annualQuota;
    if (type.id !== 'LT-UL' && duration > available) return { ok: false, message: `Insufficient balance for the new dates. Available: ${Math.max(0, available)} day(s).` };
    set((s) => ({
      leaveRequests: s.leaveRequests.map((r) => (r.id === id ? { ...r, startDate: input.startDate, endDate: input.endDate, reason: input.reason.trim() || r.reason, durationDays: duration, modifiedFrom: `${r.startDate} → ${r.endDate}`, appliedAt: new Date().toISOString(), escalated: false } : r)),
      auditLog: addAudit(s, 'update', 'LeaveRequest', `Modified leave request ${id} to ${input.startDate} → ${input.endDate}`, { entityId: id }),
    }));
    return { ok: true, message: 'Leave request updated and sent back to your manager.' };
  },

  escalateLeave: (id) => {
    const state = get();
    const req = state.leaveRequests.find((r) => r.id === id);
    if (!req) return;
    const hrAccs = accountsForRoles(state, ['hr_admin', 'super_admin']);
    const notes = makeNotifications(state, hrAccs.map((a) => a.id), {
      title: 'Leave approval overdue — escalated', message: `Leave request ${id} has been pending with the manager for more than 24 hours and was escalated.`, type: 'warning', link: '/leave',
    });
    set((s) => ({
      leaveRequests: s.leaveRequests.map((r) => (r.id === id ? { ...r, escalated: true } : r)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'workflow', 'LeaveRequest', `Manually escalated leave request ${id} to HR`, { entityId: id }),
    }));
  },

  runAutomations: () => {
    const state = get();
    const now = Date.now();
    let changed = false;
    const moved: string[] = [];
    const escalated: string[] = [];
    const requests = state.leaveRequests.map((r) => {
      if (r.status !== 'Pending Manager' || r.managerAction) return r;
      const waitedH = (now - new Date(r.appliedAt).getTime()) / 3600000;
      if (waitedH > 48) {
        changed = true;
        moved.push(r.id);
        return { ...r, status: 'Pending HR' as const, escalated: true, managerAction: { by: 'System (auto-escalation)', at: new Date().toISOString(), note: 'No manager action within 48 hours. Auto-escalated to HR validation.' } };
      }
      if (waitedH > 24 && !r.escalated) {
        changed = true;
        escalated.push(r.id);
        return { ...r, escalated: true };
      }
      return r;
    });
    if (!changed) return;
    const hrAccs = accountsForRoles(state, ['hr_admin']);
    const notes = [
      ...makeNotifications(state, hrAccs.map((a) => a.id), {
        title: `${moved.length} leave request${moved.length === 1 ? '' : 's'} auto-escalated to HR`,
        message: moved.length ? `No manager action within 48 hours: ${moved.join(', ')}. These are now pending HR validation.` : 'A leave request has crossed the 24-hour manager SLA and was flagged as escalated.',
        type: 'warning', link: '/leave',
      }),
    ];
    set((s) => ({
      leaveRequests: requests,
      notifications: notes.length ? [...notes, ...s.notifications] : s.notifications,
      auditLog: [
        ...moved.map((id) => makeAudit(s, 'workflow', 'LeaveRequest', `Auto-escalated ${id} to HR after 48 hours without manager action`, { entityId: id })),
        ...escalated.map((id) => makeAudit(s, 'workflow', 'LeaveRequest', `Flagged ${id} as SLA breached after 24 hours`, { entityId: id })),
        ...s.auditLog,
      ],
    }));
  },

  clockIn: () => {
    const state = get();
    const actor = actorOf(state);
    const emp = actor.employee;
    if (!emp) return { ok: false, message: 'No employee profile is linked to this session.' };
    const today = todayISO();
    const existing = state.attendance.find((a) => a.employeeId === emp.id && a.date === today);
    if (existing?.punchIn && !existing.punchOut) return { ok: false, message: 'You are already clocked in. Use Clock out at the end of your day.' };
    if (existing?.punchIn && existing.punchOut) return { ok: false, message: 'You have already completed your punch-out for today.' };
    if (existing?.status === 'On Leave') return { ok: false, message: 'You are on approved leave today, so clock-in is not available.' };
    if (existing?.status === 'Holiday') return { ok: false, message: 'Today is a company holiday. Enjoy your day off!' };
    const shift = shifts.find((s) => s.id === emp.shiftId) || shifts[0];
    const [sh, sm] = shift.startTime.split(':').map(Number);
    const now = nowTime();
    const [nh, nm] = now.split(':').map(Number);
    const late = nh * 60 + nm > sh * 60 + sm + shift.graceMinutes;
    const rec: AttendanceRecord = {
      id: existing?.id || `ATT-${emp.id}-${today}`, employeeId: emp.id, date: today, punchIn: now, punchOut: null, source: 'Web', status: existing?.status === 'Regularized' ? 'Regularized' : 'Present', workHours: 0, overtimeMins: 0, flags: late ? ['Late'] : [],
    };
    set((s) => ({
      attendance: existing ? s.attendance.map((a) => (a.id === existing.id ? rec : a)) : [...s.attendance, rec],
      auditLog: addAudit(s, 'create', 'Attendance', `${actor.actorName} clocked in at ${now}${late ? ' (late arrival flagged)' : ''}`, { entityId: rec.id }),
    }));
    return { ok: true, message: `Clocked in at ${now}${late ? '. Late arrival flagged.' : '.'}` };
  },

  clockOut: () => {
    const state = get();
    const actor = actorOf(state);
    const emp = actor.employee;
    if (!emp) return { ok: false, message: 'No employee profile is linked to this session.' };
    const today = todayISO();
    const rec = state.attendance.find((a) => a.employeeId === emp.id && a.date === today);
    if (!rec || !rec.punchIn) return { ok: false, message: 'You have not clocked in yet.' };
    if (rec.punchOut) return { ok: false, message: 'You have already clocked out for today.' };
    const now = nowTime();
    const span = hoursBetween(rec.punchIn, now);
    const workHours = Math.max(0, Math.round((span > 6 ? span - 1 : span) * 100) / 100);
    const overtimeMins = workHours > 8.5 ? Math.round((workHours - 8.5) * 60) : 0;
    const flags = new Set(rec.flags);
    if (overtimeMins >= 15) flags.add('Overtime');
    const updated: AttendanceRecord = { ...rec, punchOut: now, workHours, overtimeMins: overtimeMins >= 15 ? overtimeMins : 0, flags: [...flags] };
    set((s) => ({
      attendance: s.attendance.map((a) => (a.id === rec.id ? updated : a)),
      auditLog: addAudit(s, 'update', 'Attendance', `${actor.actorName} clocked out at ${now} — ${workHours}h worked`, { entityId: rec.id }),
    }));
    return { ok: true, message: `Clocked out at ${now}. Worked ${workHours}h today.` };
  },

  addRegularization: (input) => {
    const state = get();
    const actor = actorOf(state);
    const emp = actor.employee;
    if (!emp) return { ok: false, message: 'No employee profile linked to this session.' };
    if (!input.date || !input.requestedIn || !input.requestedOut || !input.reason.trim()) return { ok: false, message: 'Please fill in the date, punch times and reason.' };
    if (input.date > todayISO()) return { ok: false, message: 'Regularisation can only be requested for today or past dates.' };
    if (state.regularizationRequests.some((r) => r.employeeId === emp.id && r.date === input.date && r.status === 'Pending')) return { ok: false, message: 'A regularisation request for this date is already pending.' };
    const id = `REG-${String(state.regularizationRequests.reduce((m, r) => Math.max(m, Number(r.id.replace(/\D/g, '')) || 0), 0) + 1).padStart(3, '0')}`;
    const req = { id, employeeId: emp.id, date: input.date, requestedIn: input.requestedIn, requestedOut: input.requestedOut, reason: input.reason.trim(), status: 'Pending' as const, managerId: emp.managerId || '', createdAt: new Date().toISOString() };
    const managerAcc = accountForEmployee(state, req.managerId);
    const notes = makeNotifications(state, managerAcc ? [managerAcc.id] : [], { title: 'Attendance regularisation request', message: `${actor.actorName} requested regularisation for ${input.date} (${input.requestedIn}–${input.requestedOut}).`, type: 'approval', link: '/attendance?tab=regularization' });
    set((s) => ({
      regularizationRequests: [req, ...s.regularizationRequests],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'Regularization', `${actor.actorName} requested attendance regularisation for ${input.date}`, { entityId: id }),
    }));
    return { ok: true, message: 'Regularisation request submitted to your manager.' };
  },

  reviewRegularization: (id, decision) => {
    const state = get();
    const actor = actorOf(state);
    const req = state.regularizationRequests.find((r) => r.id === id);
    if (!req) return;
    const isHr = ['hr_admin', 'super_admin'].includes(actor.actorRole);
    if (actor.actorId !== req.managerId && !isHr) return;
    const workHours = Math.max(0, Math.round((hoursBetween(req.requestedIn, req.requestedOut) - 1) * 100) / 100);
    let attendance = state.attendance;
    if (decision === 'Approved') {
      const existing = state.attendance.find((a) => a.employeeId === req.employeeId && a.date === req.date);
      if (existing) {
        attendance = state.attendance.map((a) =>
          a.id === existing.id ? { ...a, punchIn: req.requestedIn, punchOut: req.requestedOut, status: 'Regularized' as const, workHours, overtimeMins: workHours > 8.5 ? Math.round((workHours - 8.5) * 60) : 0, flags: workHours > 8.5 ? (['Overtime'] as AttendanceRecord['flags']) : [], note: `Regularized via ${req.id}` } : a
        );
      } else {
        attendance = [...state.attendance, { id: `ATT-${req.employeeId}-${req.date}`, employeeId: req.employeeId, date: req.date, punchIn: req.requestedIn, punchOut: req.requestedOut, source: 'Web', status: 'Regularized', workHours, overtimeMins: 0, flags: [], note: `Regularized via ${req.id}` }];
      }
    }
    const empAcc = accountForEmployee(state, req.employeeId);
    const notes = makeNotifications(state, empAcc ? [empAcc.id] : [], { title: `Regularisation ${decision.toLowerCase()}`, message: `Your attendance regularisation request for ${req.date} was ${decision.toLowerCase()}.`, type: decision === 'Approved' ? 'success' : 'warning', link: '/attendance' });
    set((s) => ({
      regularizationRequests: s.regularizationRequests.map((r) => (r.id === id ? { ...r, status: decision, reviewedBy: actor.actorName } : r)),
      attendance,
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, decision === 'Approved' ? 'approve' : 'reject', 'Regularization', `${decision} attendance regularisation ${id} for ${req.employeeId}`, { entityId: id }),
    }));
  },

  createTimesheet: (input, submit) => {
    const state = get();
    const actor = actorOf(state);
    const emp = actor.employee;
    if (!emp) return;
    if (!input.project.trim() || !input.task.trim()) return;
    const entry: TimesheetEntry = {
      id: uid('TS'), employeeId: emp.id, weekStart: input.weekStart, project: input.project.trim(), task: input.task.trim(),
      mon: Number(input.mon) || 0, tue: Number(input.tue) || 0, wed: Number(input.wed) || 0, thu: Number(input.thu) || 0, fri: Number(input.fri) || 0,
      status: submit ? 'Submitted' : 'Draft', managerId: emp.managerId, note: submit ? 'Submitted for manager approval.' : undefined,
    };
    const managerAcc = accountForEmployee(state, emp.managerId || '');
    const notes = submit ? makeNotifications(state, managerAcc ? [managerAcc.id] : [], { title: 'Timesheet submitted', message: `${actor.actorName} submitted a timesheet for the week of ${input.weekStart}.`, type: 'approval', link: '/attendance?tab=timesheets' }) : [];
    set((s) => ({
      timesheets: [entry, ...s.timesheets],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'Timesheet', `${actor.actorName} ${submit ? 'submitted' : 'saved'} a timesheet (${input.project})`, { entityId: entry.id }),
    }));
  },

  submitTimesheet: (id) => {
    const state = get();
    const actor = actorOf(state);
    const ts = state.timesheets.find((t) => t.id === id);
    if (!ts || ts.status !== 'Draft') return;
    const managerAcc = accountForEmployee(state, ts.managerId || '');
    const notes = makeNotifications(state, managerAcc ? [managerAcc.id] : [], { title: 'Timesheet submitted', message: `${actor.actorName} submitted a timesheet for the week of ${ts.weekStart}.`, type: 'approval', link: '/attendance?tab=timesheets' });
    set((s) => ({
      timesheets: s.timesheets.map((t) => (t.id === id ? { ...t, status: 'Submitted', managerId: ts.managerId, note: 'Submitted for manager approval.' } : t)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'update', 'Timesheet', `Submitted timesheet ${id} for approval`, { entityId: id }),
    }));
  },

  reviewTimesheet: (id, decision) => {
    const state = get();
    const actor = actorOf(state);
    const ts = state.timesheets.find((t) => t.id === id);
    if (!ts || ts.status !== 'Submitted') return;
    const isHr = ['hr_admin', 'super_admin'].includes(actor.actorRole);
    if (actor.actorId !== ts.managerId && !isHr) return;
    const empAcc = accountForEmployee(state, ts.employeeId);
    const notes = makeNotifications(state, empAcc ? [empAcc.id] : [], { title: `Timesheet ${decision.toLowerCase()}`, message: `Your timesheet for the week of ${ts.weekStart} was ${decision.toLowerCase()} by ${actor.actorName}.`, type: decision === 'Approved' ? 'success' : 'warning', link: '/attendance?tab=timesheets' });
    set((s) => ({
      timesheets: s.timesheets.map((t) => (t.id === id ? { ...t, status: decision, note: decision === 'Approved' ? `Approved by ${actor.actorName}.` : `Rejected by ${actor.actorName}. Please revise and resubmit.` } : t)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, decision === 'Approved' ? 'approve' : 'reject', 'Timesheet', `${decision} timesheet ${id} (${ts.project}) for ${ts.employeeId}`, { entityId: id }),
    }));
  },

  requestShiftSwap: (input) => {
    const state = get();
    const actor = actorOf(state);
    const emp = actor.employee;
    if (!emp) return { ok: false, message: 'No employee profile linked to this session.' };
    const partner = state.employees.find((e) => e.id === input.partnerId);
    if (!partner || partner.id === emp.id) return { ok: false, message: 'Select a teammate to swap with.' };
    if (!input.date || input.date < todayISO()) return { ok: false, message: 'Choose a current or future date.' };
    if (!input.reason.trim()) return { ok: false, message: 'Add a reason for the swap.' };
    const id = `SWAP-${String(state.shiftSwaps.reduce((m, s) => Math.max(m, Number(s.id.replace(/\D/g, '')) || 0), 0) + 1).padStart(3, '0')}`;
    const req: ShiftSwapRequest = { id, requesterId: emp.id, partnerId: partner.id, date: input.date, fromShiftId: emp.shiftId, toShiftId: input.toShiftId, reason: input.reason.trim(), status: 'Pending', createdAt: new Date().toISOString() };
    const partnerAcc = accountForEmployee(state, partner.id);
    const notes = makeNotifications(state, partnerAcc ? [partnerAcc.id] : [], { title: 'Shift swap request', message: `${actor.actorName} requested a shift swap with you on ${input.date}.`, type: 'info', link: '/attendance?tab=shifts' });
    set((s) => ({
      shiftSwaps: [req, ...s.shiftSwaps],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'ShiftSwap', `${actor.actorName} requested a shift swap with ${partner.firstName} ${partner.lastName} on ${input.date}`, { entityId: id }),
    }));
    return { ok: true, message: 'Shift swap request submitted to your manager.' };
  },

  reviewShiftSwap: (id, decision) => {
    const state = get();
    const actor = actorOf(state);
    const req = state.shiftSwaps.find((s) => s.id === id);
    if (!req || req.status !== 'Pending') return;
    const emp = state.employees.find((e) => e.id === req.requesterId);
    const isHr = ['hr_admin', 'super_admin'].includes(actor.actorRole);
    if (actor.actorId !== emp?.managerId && !isHr) return;
    let rosters = state.rosters;
    if (decision === 'Approved') {
      const weekStart = startOfWeek(req.date);
      const dayIdx = (parseISO(req.date).getDay() + 6) % 7;
      rosters = state.rosters.map((r) => {
        if (r.weekStart !== weekStart) return r;
        if (r.employeeId === req.requesterId) {
          const days = [...r.days];
          days[dayIdx] = shiftLabelById[req.toShiftId] || days[dayIdx];
          return { ...r, days: days as RosterEntry['days'] };
        }
        if (r.employeeId === req.partnerId) {
          const days = [...r.days];
          days[dayIdx] = shiftLabelById[req.fromShiftId] || days[dayIdx];
          return { ...r, days: days as RosterEntry['days'] };
        }
        return r;
      });
    }
    const acc1 = accountForEmployee(state, req.requesterId);
    const acc2 = accountForEmployee(state, req.partnerId);
    const notes = makeNotifications(state, [acc1?.id || '', acc2?.id || ''], { title: `Shift swap ${decision.toLowerCase()}`, message: `The shift swap for ${req.date} was ${decision.toLowerCase()} by ${actor.actorName}.${decision === 'Approved' ? ' The roster has been updated.' : ''}`, type: decision === 'Approved' ? 'success' : 'warning', link: '/attendance?tab=shifts' });
    set((s) => ({
      shiftSwaps: s.shiftSwaps.map((x) => (x.id === id ? { ...x, status: decision } : x)),
      rosters,
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, decision === 'Approved' ? 'approve' : 'reject', 'ShiftSwap', `${decision} shift swap ${id} for ${req.date}`, { entityId: id }),
    }));
  },

  addHoliday: (input) => {
    if (!input.name.trim() || !input.date) return;
    const id = uid('HOL');
    set((s) => ({
      holidays: [...s.holidays, { id, name: input.name.trim(), date: input.date, type: input.type, locations: input.locations, year: Number(input.date.slice(0, 4)) }],
      auditLog: addAudit(s, 'create', 'Holiday', `Added holiday "${input.name}" on ${input.date}`, { entityId: id }),
    }));
  },
});

export { shiftIdByLabel };
