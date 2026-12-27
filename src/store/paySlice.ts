import type { StateCreator } from 'zustand';
import type { AppStore } from './types';
import type { BenefitEnrollment, Dependent, ExpenseClaim, PayrollRun, Payslip } from '../types';
import { endOfMonth, monthLabel, parseISO, uid } from '../lib/utils';
import { calcPayslip, employerCostOf, makeSalaryStructure } from '../lib/payroll';
import { EXPENSE_POLICY } from '../data/seed/pay';
import { accountForEmployee, accountsForRoles, actorOf, makeAudit, makeNotifications } from './helpers';
import { canApprovePayroll } from '../lib/permissions';

export interface ExpenseInput {
  category: ExpenseClaim['category'];
  title: string;
  date: string;
  amount: number;
  notes?: string;
  receiptName?: string;
  ocrScanned?: boolean;
  merchant?: string;
}

export interface PaySlice {
  buildPayrollRun: (month: string, notes?: string) => { ok: boolean; message: string; runId?: string };
  submitPayrollRun: (runId: string) => { ok: boolean; message: string };
  approvePayrollRun: (runId: string) => { ok: boolean; message: string };
  returnPayrollRun: (runId: string) => { ok: boolean; message: string };
  lockPayrollRun: (runId: string) => { ok: boolean; message: string };
  reviseSalary: (employeeId: string, newCtc: number, effectiveDate: string, reason: string) => { ok: boolean; message: string };
  submitExpense: (input: ExpenseInput, submit: boolean) => { ok: boolean; message: string; id?: string };
  approveExpense: (id: string, note?: string) => { ok: boolean; message: string };
  rejectExpense: (id: string, note: string) => { ok: boolean; message: string };
  submitDraftExpense: (id: string) => void;
  reconcileCardTransaction: (id: string, claimId?: string) => void;
  enrollBenefit: (planId: string) => { ok: boolean; message: string };
  waiveBenefit: (enrollmentId: string) => { ok: boolean; message: string };
  addDependent: (enrollmentId: string, dep: { name: string; relation: Dependent['relation']; dob: string; documentName?: string }) => { ok: boolean; message: string };
  verifyDependent: (enrollmentId: string, dependentId: string) => void;
  togglePlanEnrollment: (planId: string) => void;
}

function addAudit(s: AppStore, action: Parameters<typeof makeAudit>[1], entity: string, description: string, extra?: Parameters<typeof makeAudit>[4]) {
  return [makeAudit(s, action, entity, description, extra), ...s.auditLog];
}

export const createPaySlice: StateCreator<AppStore, [], [], PaySlice> = (set, get) => ({
  buildPayrollRun: (month, notes) => {
    const state = get();
    const actor = actorOf(state);
    if (!['payroll_officer', 'hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'Only Payroll Officer or HR Admin can prepare a payroll run.' };
    if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, message: 'Select a valid payroll month.' };
    const existing = state.payrollRuns.find((r) => r.month === month);
    if (existing && existing.status !== 'Draft') return { ok: false, message: `${existing.periodLabel} payroll is ${existing.status}. Only a draft run can be rebuilt.` };
    const end = endOfMonth(`${month}-01`);
    const daysInMonth = parseISO(end).getDate();
    const eligible = state.employees.filter((e) => e.status !== 'Terminated' && e.joinDate <= end);
    if (!eligible.length) return { ok: false, message: 'No eligible employees found for this month.' };
    const includedClaims = state.expenseClaims.filter((c) => c.status === 'Approved' && !c.paidInRunId && eligible.some((e) => e.id === c.employeeId));
    const payslips: Payslip[] = eligible.map((employee) => {
      const structure = makeSalaryStructure(employee.id, employee.ctcAnnual, employee.joinDate);
      const benefitDeduction = state.benefitEnrollments
        .filter((en) => en.employeeId === employee.id && en.status === 'Enrolled')
        .reduce((acc, en) => acc + (state.benefitPlans.find((p) => p.id === en.planId)?.employeeCostMonthly || 0), 0);
      const lopDays = state.leaveRequests
        .filter((r) => r.employeeId === employee.id && r.status === 'Approved' && r.leaveTypeId === 'LT-UL' && r.startDate.startsWith(month))
        .reduce((acc, r) => acc + r.durationDays, 0);
      const overtimeMins = Math.min(600, state.attendance.filter((a) => a.employeeId === employee.id && a.date.startsWith(month)).reduce((acc, a) => acc + a.overtimeMins, 0));
      const reimbursement = state.expenseClaims.filter((c) => c.employeeId === employee.id && c.status === 'Approved' && !c.paidInRunId).reduce((acc, c) => acc + c.amount, 0);
      return calcPayslip(employee, structure, { daysInMonth, lopDays, overtimeMins, reimbursement, benefitDeduction, overtimeMultiplier: state.settings.overtimeMultiplier });
    });
    const totals = payslips.reduce(
      (acc, slip) => {
        const employee = eligible.find((e) => e.id === slip.employeeId)!;
        const structure = makeSalaryStructure(employee.id, employee.ctcAnnual, employee.joinDate);
        return { gross: acc.gross + slip.grossEarnings, deductions: acc.deductions + slip.totalDeductions, net: acc.net + slip.netPay, cost: acc.cost + employerCostOf(structure, slip) };
      },
      { gross: 0, deductions: 0, net: 0, cost: 0 }
    );
    const now = new Date().toISOString();
    const run: PayrollRun = {
      id: existing?.id || `PR-${month}`, month, periodLabel: monthLabel(month), payDate: `${month}-28`, cutoffDate: `${month}-25`, status: 'Draft', createdAt: now, createdBy: actor.actorName,
      employeeCount: payslips.length, totalGross: totals.gross, totalDeductions: totals.deductions, totalNet: totals.net, totalEmployerCost: totals.cost, payslips,
      reimbursementClaimIds: includedClaims.map((c) => c.id),
      notes: notes?.trim() || 'Auto-picked attendance, overtime, loss of pay, benefit deductions and approved reimbursements. Review before submitting for approval.',
    };
    set((s) => ({
      payrollRuns: existing ? s.payrollRuns.map((r) => (r.id === existing.id ? run : r)) : [run, ...s.payrollRuns],
      auditLog: addAudit(s, existing ? 'update' : 'create', 'PayrollRun', `${existing ? 'Rebuilt' : 'Prepared'} ${run.periodLabel} payroll draft for ${run.employeeCount} employees (net ₹${run.totalNet.toLocaleString('en-IN')})`, { entityId: run.id }),
    }));
    return { ok: true, message: `${run.periodLabel} payroll draft ${existing ? 'rebuilt' : 'prepared'} with ${run.employeeCount} employees.`, runId: run.id };
  },

  submitPayrollRun: (runId) => {
    const state = get();
    const actor = actorOf(state);
    const run = state.payrollRuns.find((r) => r.id === runId);
    if (!run) return { ok: false, message: 'Payroll run not found.' };
    if (!['payroll_officer', 'hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'You do not have permission to submit payroll.' };
    if (run.status !== 'Draft') return { ok: false, message: `Only a draft run can be submitted (current status: ${run.status}).` };
    const hrAccs = accountsForRoles(state, ['hr_admin', 'executive']);
    const notes = makeNotifications(state, hrAccs.map((a) => a.id), {
      title: `${run.periodLabel} payroll needs approval`, message: `${actor.actorName} submitted ${run.periodLabel} payroll for approval. Net payout: ₹${run.totalNet.toLocaleString('en-IN')} across ${run.employeeCount} employees.`, type: 'approval', link: '/payroll',
    });
    set((s) => ({
      payrollRuns: s.payrollRuns.map((r) => (r.id === runId ? { ...r, status: 'Pending Approval', submittedBy: actor.actorName } : r)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'payroll', 'PayrollRun', `Submitted ${run.periodLabel} payroll for approval (net ₹${run.totalNet.toLocaleString('en-IN')})`, { entityId: runId }),
    }));
    return { ok: true, message: `${run.periodLabel} payroll submitted for approval. An HR Admin or Executive must approve it.` };
  },

  approvePayrollRun: (runId) => {
    const state = get();
    const actor = actorOf(state);
    const run = state.payrollRuns.find((r) => r.id === runId);
    if (!run) return { ok: false, message: 'Payroll run not found.' };
    if (actor.account && !canApprovePayroll(actor.account.role)) return { ok: false, message: 'Your role cannot approve payroll. This is part of segregation of duties.' };
    if (run.status !== 'Pending Approval') return { ok: false, message: `Only a run pending approval can be approved (current status: ${run.status}).` };
    if (run.submittedBy && run.submittedBy === actor.actorName) return { ok: false, message: 'Segregation of duties: the person who submitted the run cannot approve it.' };
    const payrollAccs = accountsForRoles(state, ['payroll_officer']);
    const notes = makeNotifications(state, payrollAccs.map((a) => a.id), {
      title: `${run.periodLabel} payroll approved`, message: `${actor.actorName} approved ${run.periodLabel} payroll. You can now lock the run and publish payslips.`, type: 'success', link: '/payroll',
    });
    set((s) => ({
      payrollRuns: s.payrollRuns.map((r) => (r.id === runId ? { ...r, status: 'Approved', approvedBy: actor.actorName, approvedAt: new Date().toISOString() } : r)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'approve', 'PayrollRun', `Approved ${run.periodLabel} payroll — net ₹${run.totalNet.toLocaleString('en-IN')}`, { entityId: runId }),
    }));
    return { ok: true, message: `${run.periodLabel} payroll approved. The payroll team can now lock and process it.` };
  },

  returnPayrollRun: (runId) => {
    const state = get();
    const actor = actorOf(state);
    const run = state.payrollRuns.find((r) => r.id === runId);
    if (!run) return { ok: false, message: 'Payroll run not found.' };
    if (!['executive', 'hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'Only an Executive, HR Admin or Super Admin can return a payroll run to the preparer.' };
    if (run.status !== 'Pending Approval') return { ok: false, message: `Only a run pending approval can be returned (current status: ${run.status}).` };
    const payrollAccs = accountsForRoles(state, ['payroll_officer']);
    const notes = makeNotifications(state, payrollAccs.map((a) => a.id), {
      title: `${run.periodLabel} payroll returned to preparer`, message: `${actor.actorName} returned ${run.periodLabel} payroll to Draft for corrections. Update the run and submit it again.`, type: 'warning', link: '/payroll',
    });
    set((s) => ({
      payrollRuns: s.payrollRuns.map((r) => (r.id === runId ? { ...r, status: 'Draft', submittedBy: undefined, approvedBy: undefined, approvedAt: undefined } : r)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'workflow', 'PayrollRun', `Returned ${run.periodLabel} payroll to Draft for corrections`, { entityId: runId }),
    }));
    return { ok: true, message: `${run.periodLabel} payroll returned to Draft. The payroll team has been notified.` };
  },

  lockPayrollRun: (runId) => {
    const state = get();
    const actor = actorOf(state);
    const run = state.payrollRuns.find((r) => r.id === runId);
    if (!run) return { ok: false, message: 'Payroll run not found.' };
    if (!['payroll_officer', 'hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'You do not have permission to lock payroll.' };
    if (run.status !== 'Approved') return { ok: false, message: 'Payroll must be approved before it can be locked and processed.' };
    const now = new Date().toISOString();
    const empIds = new Set(run.payslips.map((p) => p.employeeId));
    const includedClaimIds = new Set(run.reimbursementClaimIds || []);
    const employeeAccountIds = state.accounts.filter((a) => empIds.has(a.employeeId) && a.active).map((a) => a.id);
    const notes = makeNotifications(state, employeeAccountIds, {
      title: `Your ${run.periodLabel} payslip is ready`, message: `Payroll has been processed. Net pay will be credited on ${run.payDate}. Download your payslip from My Workspace → Pay & Documents.`, type: 'success', link: '/workspace?tab=pay',
    });
    set((s) => ({
      payrollRuns: s.payrollRuns.map((r) => (r.id === runId ? { ...r, status: 'Locked', lockedAt: now } : r)),
      expenseClaims: s.expenseClaims.map((c) => (c.status === 'Approved' && !c.paidInRunId && includedClaimIds.has(c.id) ? { ...c, status: 'Paid', paidInRunId: run.id } : c)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'payroll', 'PayrollRun', `Locked and processed ${run.periodLabel} payroll. Payslips published to ${run.employeeCount} employees.`, { entityId: runId }),
    }));
    return { ok: true, message: `${run.periodLabel} payroll locked. Payslips are now available to employees.` };
  },

  reviseSalary: (employeeId, newCtc, effectiveDate, reason) => {
    const state = get();
    const actor = actorOf(state);
    if (!['payroll_officer', 'hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'You do not have permission to revise salary.' };
    const emp = state.employees.find((e) => e.id === employeeId);
    if (!emp) return { ok: false, message: 'Employee not found.' };
    if (!Number.isFinite(newCtc) || newCtc <= 0) return { ok: false, message: 'Enter a valid annual CTC.' };
    if (!reason.trim()) return { ok: false, message: 'Add a reason for the revision.' };
    const id = uid('REV');
    const revision = { id, employeeId, effectiveDate, previousCtc: emp.ctcAnnual, newCtc, reason: reason.trim(), approvedBy: actor.actorName, createdAt: new Date().toISOString() };
    const empAcc = accountForEmployee(state, employeeId);
    const notes = makeNotifications(state, empAcc ? [empAcc.id] : [], { title: 'Salary revision recorded', message: `Your annual CTC has been revised to ₹${newCtc.toLocaleString('en-IN')} effective ${effectiveDate}.`, type: 'success', link: '/workspace?tab=pay' });
    set((s) => ({
      salaryRevisions: [revision, ...s.salaryRevisions],
      employees: s.employees.map((e) => (e.id === employeeId ? { ...e, ctcAnnual: newCtc } : e)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'update', 'SalaryRevision', `Revised annual CTC for ${emp.firstName} ${emp.lastName} from ₹${emp.ctcAnnual.toLocaleString('en-IN')} to ₹${newCtc.toLocaleString('en-IN')} effective ${effectiveDate}`, { entityId: id, before: String(emp.ctcAnnual), after: String(newCtc) }),
    }));
    return { ok: true, message: `Salary revised for ${emp.firstName} ${emp.lastName}. New structure applies to payroll runs from ${effectiveDate}.` };
  },

  submitExpense: (input, submit) => {
    const state = get();
    const actor = actorOf(state);
    const emp = actor.employee;
    if (!emp) return { ok: false, message: 'No employee profile linked to this session.' };
    if (!input.title.trim()) return { ok: false, message: 'Add a title for the claim.' };
    if (!Number.isFinite(input.amount) || input.amount <= 0) return { ok: false, message: 'Enter a valid amount greater than zero.' };
    if (!input.date) return { ok: false, message: 'Select the expense date.' };
    if (input.date > new Date().toISOString().slice(0, 10)) return { ok: false, message: 'Expense date cannot be in the future.' };
    if (submit && !input.receiptName) return { ok: false, message: 'Attach a receipt before submitting the claim.' };
    const limit = EXPENSE_POLICY[input.category] || 5000;
    const id = `EXP-${String(state.expenseClaims.reduce((m, c) => Math.max(m, Number(c.id.replace(/\D/g, '')) || 0), 0) + 1).padStart(3, '0')}`;
    const claim: ExpenseClaim = {
      id, employeeId: emp.id, category: input.category, title: input.title.trim(), date: input.date, amount: Math.round(input.amount * 100) / 100, currency: 'INR',
      receiptName: input.receiptName, status: submit ? 'Pending Manager' : 'Draft', managerId: emp.managerId, policyLimit: limit, policyException: input.amount > limit,
      notes: input.notes?.trim() || '', submittedAt: submit ? new Date().toISOString() : undefined, ocrScanned: input.ocrScanned, merchant: input.merchant,
    };
    let notes: ReturnType<typeof makeNotifications> = [];
    if (submit) {
      const managerAcc = emp.managerId ? accountForEmployee(state, emp.managerId) : undefined;
      notes = makeNotifications(state, managerAcc ? [managerAcc.id] : accountsForRoles(state, ['hr_admin']).map((a) => a.id), {
        title: 'Expense claim awaiting your approval', message: `${actor.actorName} submitted a ${input.category} claim of ₹${claim.amount.toLocaleString('en-IN')}${claim.policyException ? ' (above policy limit)' : ''}.`, type: 'approval', link: '/expenses',
      });
    }
    set((s) => ({
      expenseClaims: [claim, ...s.expenseClaims],
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'ExpenseClaim', `${actor.actorName} ${submit ? 'submitted' : 'saved'} expense claim ${id} — ₹${claim.amount.toLocaleString('en-IN')} (${input.category})`, { entityId: id }),
    }));
    return { ok: true, message: submit ? `Expense claim ${id} submitted for manager approval.` : `Expense claim ${id} saved as draft.`, id };
  },

  approveExpense: (id, note) => {
    const state = get();
    const actor = actorOf(state);
    const claim = state.expenseClaims.find((c) => c.id === id);
    if (!claim) return { ok: false, message: 'Expense claim not found.' };
    const isHr = ['hr_admin', 'super_admin'].includes(actor.actorRole);
    const isFinance = ['payroll_officer', 'hr_admin', 'super_admin'].includes(actor.actorRole);
    const now = new Date().toISOString();
    const empAcc = accountForEmployee(state, claim.employeeId);
    const emp = state.employees.find((e) => e.id === claim.employeeId);
    let notes: ReturnType<typeof makeNotifications> = [];
    if (claim.status === 'Pending Manager') {
      if (actor.actorId !== claim.managerId && !isHr) return { ok: false, message: 'Only the reporting manager or HR can approve this stage.' };
      const financeAccs = accountsForRoles(state, ['payroll_officer', 'hr_admin']);
      notes = makeNotifications(state, financeAccs.map((a) => a.id), { title: 'Expense claim needs Finance review', message: `${emp?.firstName} ${emp?.lastName}'s ${claim.category} claim of ₹${claim.amount.toLocaleString('en-IN')} was approved by the manager.`, type: 'approval', link: '/expenses' });
      set((s) => ({
        expenseClaims: s.expenseClaims.map((c) => (c.id === id ? { ...c, status: 'Pending Finance', managerAction: { by: actor.actorName, at: now } } : c)),
        notifications: [...notes, ...s.notifications],
        auditLog: addAudit(s, 'approve', 'ExpenseClaim', `Manager approval recorded for expense claim ${id}; moved to Finance`, { entityId: id }),
      }));
      return { ok: true, message: 'Manager approval recorded. Claim moved to Finance for policy check.' };
    }
    if (claim.status === 'Pending Finance') {
      if (!isFinance) return { ok: false, message: 'Only Finance, Payroll Officer or HR Admin can approve this stage.' };
      notes = makeNotifications(state, empAcc ? [empAcc.id] : [], { title: 'Expense claim approved', message: `Your ${claim.category} claim ${id} of ₹${claim.amount.toLocaleString('en-IN')} is approved and will be paid with the next payroll cycle.`, type: 'success', link: '/expenses' });
      set((s) => ({
        expenseClaims: s.expenseClaims.map((c) => (c.id === id ? { ...c, status: 'Approved', financeAction: { by: actor.actorName, at: now, note: note || 'Policy limit checked and approved.' } } : c)),
        notifications: [...notes, ...s.notifications],
        auditLog: addAudit(s, 'approve', 'ExpenseClaim', `Finance approved expense claim ${id} — ₹${claim.amount.toLocaleString('en-IN')}`, { entityId: id }),
      }));
      return { ok: true, message: 'Claim approved. It will be included in the next payroll run.' };
    }
    return { ok: false, message: `This claim is already ${claim.status.toLowerCase()}.` };
  },

  rejectExpense: (id, note) => {
    const state = get();
    const actor = actorOf(state);
    const claim = state.expenseClaims.find((c) => c.id === id);
    if (!claim) return { ok: false, message: 'Expense claim not found.' };
    const isHr = ['hr_admin', 'super_admin'].includes(actor.actorRole);
    const isFinance = ['payroll_officer', 'hr_admin', 'super_admin'].includes(actor.actorRole);
    if (!note.trim()) return { ok: false, message: 'Add a rejection reason.' };
    const now = new Date().toISOString();
    const empAcc = accountForEmployee(state, claim.employeeId);
    if (claim.status === 'Pending Manager') {
      if (actor.actorId !== claim.managerId && !isHr) return { ok: false, message: 'Only the reporting manager or HR can reject this claim.' };
    } else if (claim.status === 'Pending Finance') {
      if (!isFinance) return { ok: false, message: 'Only Finance can reject this claim at this stage.' };
    } else {
      return { ok: false, message: `This claim is already ${claim.status.toLowerCase()}.` };
    }
    const notes = makeNotifications(state, empAcc ? [empAcc.id] : [], { title: 'Expense claim rejected', message: `Your ${claim.category} claim ${id} was rejected. Reason: ${note.trim()}`, type: 'warning', link: '/expenses' });
    set((s) => ({
      expenseClaims: s.expenseClaims.map((c) =>
        c.id === id
          ? {
              ...c, status: 'Rejected',
              managerAction: c.status === 'Pending Manager' ? { by: actor.actorName, at: now } : c.managerAction,
              financeAction: c.status === 'Pending Finance' ? { by: actor.actorName, at: now, note: note.trim() } : { by: actor.actorName, at: now, note: note.trim() },
            }
          : c
      ),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'reject', 'ExpenseClaim', `Rejected expense claim ${id} — ${note.trim()}`, { entityId: id }),
    }));
    return { ok: true, message: 'Expense claim rejected. The employee has been notified.' };
  },

  submitDraftExpense: (id) => {
    const state = get();
    const actor = actorOf(state);
    const claim = state.expenseClaims.find((c) => c.id === id);
    if (!claim || claim.status !== 'Draft' || claim.employeeId !== actor.actorId) return;
    if (!claim.receiptName) return;
    const managerAcc = claim.managerId ? accountForEmployee(state, claim.managerId) : undefined;
    const notes = makeNotifications(state, managerAcc ? [managerAcc.id] : accountsForRoles(state, ['hr_admin']).map((a) => a.id), { title: 'Expense claim awaiting your approval', message: `${actor.actorName} submitted a ${claim.category} claim of ₹${claim.amount.toLocaleString('en-IN')}.`, type: 'approval', link: '/expenses' });
    set((s) => ({
      expenseClaims: s.expenseClaims.map((c) => (c.id === id ? { ...c, status: 'Pending Manager', submittedAt: new Date().toISOString() } : c)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'update', 'ExpenseClaim', `Submitted draft expense claim ${id} for approval`, { entityId: id }),
    }));
  },

  reconcileCardTransaction: (id, claimId) => {
    set((s) => ({
      corpCardTransactions: s.corpCardTransactions.map((t) => (t.id === id ? { ...t, status: claimId ? 'Matched' : 'Reconciled', matchedClaimId: claimId || t.matchedClaimId } : t)),
      auditLog: addAudit(s, 'update', 'CorporateCard', claimId ? `Matched corporate card transaction ${id} with claim ${claimId}` : `Marked corporate card transaction ${id} as reconciled`, { entityId: id }),
    }));
  },

  enrollBenefit: (planId) => {
    const state = get();
    const actor = actorOf(state);
    const emp = actor.employee;
    if (!emp) return { ok: false, message: 'No employee profile linked to this session.' };
    const plan = state.benefitPlans.find((p) => p.id === planId);
    if (!plan) return { ok: false, message: 'Benefit plan not found.' };
    if (!plan.enrollmentOpen) return { ok: false, message: 'Enrollment for this plan is currently closed. It will reopen during the next enrollment window or after a qualifying life event.' };
    const existing = state.benefitEnrollments.find((e) => e.employeeId === emp.id && e.planId === planId);
    if (existing && existing.status === 'Enrolled') return { ok: false, message: 'You are already enrolled in this plan.' };
    let next: BenefitEnrollment[];
    if (existing) {
      next = state.benefitEnrollments.map((e) => (e.id === existing.id ? { ...e, status: 'Enrolled' as const, enrolledAt: new Date().toISOString(), lifeEvent: undefined } : e));
    } else {
      next = [...state.benefitEnrollments, { id: uid('ENR'), employeeId: emp.id, planId, status: 'Enrolled', enrolledAt: new Date().toISOString(), dependents: [] }];
    }
    set((s) => ({
      benefitEnrollments: next,
      auditLog: addAudit(s, 'create', 'BenefitEnrollment', `${actor.actorName} enrolled in "${plan.name}" (employee contribution ₹${plan.employeeCostMonthly}/month)`, { entityId: planId }),
    }));
    return { ok: true, message: `You are enrolled in ${plan.name}. Payroll will include the contribution from the next run.` };
  },

  waiveBenefit: (enrollmentId) => {
    const state = get();
    const actor = actorOf(state);
    const en = state.benefitEnrollments.find((e) => e.id === enrollmentId);
    if (!en) return { ok: false, message: 'Enrollment not found.' };
    if (en.employeeId !== actor.actorId && !['hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'You can only change your own enrollments.' };
    const plan = state.benefitPlans.find((p) => p.id === en.planId);
    set((s) => ({
      benefitEnrollments: s.benefitEnrollments.map((e) => (e.id === enrollmentId ? { ...e, status: 'Waived' } : e)),
      auditLog: addAudit(s, 'update', 'BenefitEnrollment', `${actor.actorName} waived "${plan?.name || en.planId}"`, { entityId: enrollmentId }),
    }));
    return { ok: true, message: `${plan?.name || 'Plan'} enrolment waived. The deduction will stop from the next payroll run.` };
  },

  addDependent: (enrollmentId, dep) => {
    const state = get();
    const actor = actorOf(state);
    const en = state.benefitEnrollments.find((e) => e.id === enrollmentId);
    if (!en) return { ok: false, message: 'Enrollment not found.' };
    if (en.employeeId !== actor.actorId && !['hr_admin', 'super_admin'].includes(actor.actorRole)) return { ok: false, message: 'You can only update your own dependents.' };
    if (!dep.name.trim() || !dep.dob) return { ok: false, message: 'Enter the dependent’s name and date of birth.' };
    const dependent: Dependent = { id: uid('DEP'), name: dep.name.trim(), relation: dep.relation, dob: dep.dob, documentName: dep.documentName || 'Document pending', verified: false };
    const plan = state.benefitPlans.find((p) => p.id === en.planId);
    const hrAccs = accountsForRoles(state, ['hr_admin']);
    const notes = makeNotifications(state, hrAccs.map((a) => a.id), { title: 'Dependent verification needed', message: `${actor.actorName} added ${dependent.name} (${dependent.relation}) to ${plan?.name || 'a benefit plan'}. Verify the document.`, type: 'approval', link: '/benefits' });
    set((s) => ({
      benefitEnrollments: s.benefitEnrollments.map((e) => (e.id === enrollmentId ? { ...e, dependents: [...e.dependents, dependent] } : e)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'create', 'Dependent', `${actor.actorName} added dependent ${dependent.name} (${dependent.relation}) to ${en.planId}`, { entityId: dependent.id }),
    }));
    return { ok: true, message: 'Dependent added. HR will verify the document and the insurer will issue the e-card within 7 working days.' };
  },

  verifyDependent: (enrollmentId, dependentId) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin', 'payroll_officer'].includes(actor.actorRole)) return;
    const en = state.benefitEnrollments.find((e) => e.id === enrollmentId);
    const dep = en?.dependents.find((d) => d.id === dependentId);
    if (!en || !dep) return;
    const empAcc = accountForEmployee(state, en.employeeId);
    const notes = makeNotifications(state, empAcc ? [empAcc.id] : [], { title: 'Dependent verified', message: `${dep.name} has been verified and added to your benefit plan.`, type: 'success', link: '/benefits' });
    set((s) => ({
      benefitEnrollments: s.benefitEnrollments.map((e) => (e.id === enrollmentId ? { ...e, dependents: e.dependents.map((d) => (d.id === dependentId ? { ...d, verified: true } : d)) } : e)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'approve', 'Dependent', `Verified dependent ${dep.name} for ${en.employeeId}`, { entityId: dependentId }),
    }));
  },

  togglePlanEnrollment: (planId) => {
    const state = get();
    const actor = actorOf(state);
    if (!['hr_admin', 'super_admin'].includes(actor.actorRole)) return;
    const plan = state.benefitPlans.find((p) => p.id === planId);
    if (!plan) return;
    set((s) => ({
      benefitPlans: s.benefitPlans.map((p) => (p.id === planId ? { ...p, enrollmentOpen: !p.enrollmentOpen } : p)),
      auditLog: addAudit(s, 'update', 'BenefitPlan', `${plan.enrollmentOpen ? 'Closed' : 'Opened'} enrollment for "${plan.name}"`, { entityId: planId }),
    }));
  },
});
