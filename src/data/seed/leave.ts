import type { Employee, LeaveBalance, LeaveLedgerEntry, LeaveRequest, LeaveType } from '../../types';
import { empId, float, iso, rng } from './ctx';
import { d } from './ctx';

export const leaveTypes: LeaveType[] = [
  { id: 'LT-AL', name: 'Annual Leave', annualQuota: 24, color: '#4f46e5', paid: true, accrualPerMonth: 2, carryForwardMax: 10, encashable: true, allowHalfDay: true, allowHourly: false, description: 'Planned vacation and personal time off. Accrues at 2 days per month.' },
  { id: 'LT-SL', name: 'Sick Leave', annualQuota: 12, color: '#f59e0b', paid: true, accrualPerMonth: 1, carryForwardMax: 0, encashable: false, allowHalfDay: true, allowHourly: false, requiresDocument: true, description: 'Medical leave. A medical certificate is required for absences longer than 2 days.' },
  { id: 'LT-CL', name: 'Casual Leave', annualQuota: 8, color: '#0ea5e9', paid: true, accrualPerMonth: 0.67, carryForwardMax: 0, encashable: false, allowHalfDay: true, allowHourly: true, description: 'Short-notice personal errands. Half-day and hourly options are available.' },
  { id: 'LT-ML', name: 'Maternity Leave', annualQuota: 182, color: '#ec4899', paid: true, accrualPerMonth: 0, carryForwardMax: 0, encashable: false, allowHalfDay: false, allowHourly: false, requiresDocument: true, description: '26 weeks of paid maternity leave as per the Maternity Benefit Act.' },
  { id: 'LT-PL', name: 'Paternity Leave', annualQuota: 15, color: '#14b8a6', paid: true, accrualPerMonth: 0, carryForwardMax: 0, encashable: false, allowHalfDay: false, allowHourly: false, description: '15 working days of paid leave for new fathers within 6 months of childbirth.' },
  { id: 'LT-BL', name: 'Bereavement Leave', annualQuota: 5, color: '#64748b', paid: true, accrualPerMonth: 0, carryForwardMax: 0, encashable: false, allowHalfDay: false, allowHourly: false, description: 'Paid leave for the loss of an immediate family member.' },
  { id: 'LT-UL', name: 'Unpaid Leave', annualQuota: 0, color: '#94a3b8', paid: false, accrualPerMonth: 0, carryForwardMax: 0, encashable: false, allowHalfDay: true, allowHourly: false, description: 'Leave without pay. Salary is deducted on a per-day basis in payroll.' },
  { id: 'LT-CO', name: 'Comp Off', annualQuota: 0, color: '#8b5cf6', paid: true, accrualPerMonth: 0, carryForwardMax: 0, encashable: false, allowHalfDay: true, allowHourly: false, description: 'Time off earned for approved weekend or holiday work. Valid for 90 days.' },
  { id: 'LT-WL', name: 'Wellness Leave', annualQuota: 6, color: '#22c55e', paid: true, accrualPerMonth: 0.5, carryForwardMax: 0, encashable: false, allowHalfDay: true, allowHourly: true, description: 'Dedicated time for mental and physical wellbeing, including preventive health checks.' },
];

export function buildLeave(employees: Employee[]) {
  const e = (i: number) => employees[i];
  const name = (i: number) => `${employees[i].firstName} ${employees[i].lastName}`;
  const leaveRequests: LeaveRequest[] = [];
  let seq = 0;

  const add = (
    empIndex: number,
    leaveTypeId: string,
    startOff: number,
    endOff: number,
    durationDays: number,
    reason: string,
    status: LeaveRequest['status'],
    appliedOff: number,
    extra: Partial<LeaveRequest> = {}
  ) => {
    seq++;
    const emp = e(empIndex);
    const req: LeaveRequest = {
      id: `LR-${String(seq).padStart(3, '0')}`,
      employeeId: emp.id,
      leaveTypeId,
      startDate: d(startOff),
      endDate: d(endOff),
      durationDays,
      reason,
      status,
      appliedAt: iso(appliedOff, 10 + (seq % 7), (seq * 13) % 60),
      managerId: emp.managerId,
      contactDuringLeave: emp.phone,
      ...extra,
    };
    if (status === 'Pending HR' || status === 'Approved' || status === 'Rejected') {
      if (emp.managerId) req.managerAction = { by: name(employees.findIndex((x) => x.id === emp.managerId)), at: iso(Math.max(appliedOff + 0.2, -1), 12, 10), note: status === 'Rejected' ? 'Team capacity is tight during this sprint.' : 'Approved. Please hand over active work.' };
    }
    if ((status === 'Pending HR' || status === 'Approved') && emp.managerId) {
      // HR action is added below for those routed past manager
    }
    leaveRequests.push(req);
    return req;
  };

  add(19, 'LT-AL', 8, 10, 3, 'Family wedding in Jaipur. All sprint tasks handed over to Nidhi.', 'Pending Manager', -1);
  add(25, 'LT-SL', 0, 0, 1, 'Fever and cold, consulting doctor today.', 'Pending Manager', 0, { appliedAt: iso(0, 9, 12) });
  add(26, 'LT-CL', 4, 4, 1, 'Apartment registration appointment.', 'Pending Manager', 0);
  add(20, 'LT-AL', 0, 2, 3, 'Diwali break with family.', 'Approved', -10);
  add(39, 'LT-CL', 0, 0, 1, 'Personal errand.', 'Approved', -4);
  add(12, 'LT-SL', 0, 0, 1, 'Migraine — resting and taking prescribed medication.', 'Approved', -1);
  add(21, 'LT-AL', 14, 18, 5, 'Annual vacation to Kerala with family.', 'Pending HR', -3);
  add(27, 'LT-CL', 2, 2, 1, 'Personal work at home.', 'Pending Manager', -3, { escalated: true });
  add(22, 'LT-SL', -20, -19, 2, 'Food poisoning. Medical certificate attached.', 'Approved', -21);
  add(23, 'LT-AL', -15, -13, 3, 'Short trip to Goa.', 'Rejected', -17);
  leaveRequests[9].managerAction!.note = 'Sprint release week — please pick dates after the 15th.';
  add(5, 'LT-AL', 21, 23, 3, 'Cousin’s wedding in Kochi. I will stay reachable on email for anything urgent.', 'Approved', -5);
  add(30, 'LT-SL', -5, -5, 1, 'Dental procedure.', 'Approved', -6);
  add(34, 'LT-CO', 5, 5, 1, 'Compensatory off for the weekend usability testing sessions.', 'Pending Manager', -1);
  add(35, 'LT-CL', 7, 7, 0.5, 'Hourly leave for a parent-teacher meeting.', 'Pending Manager', 0, { hours: 4 });
  add(18, 'LT-CL', 3, 3, 0.5, 'Half-day for a legal hearing.', 'Approved', -2, { startHalf: 'First Half' });
  add(5, 'LT-CL', -25, -25, 1, 'Visa appointment at the consulate.', 'Approved', -28);
  add(24, 'LT-WL', -8, -8, 1, 'Preventive health check-up.', 'Approved', -10);
  add(40, 'LT-UL', -3, -2, 2, 'Extended personal leave beyond paid balance.', 'Approved', -7);
  add(17, 'LT-PL', 10, 14, 5, 'Paternity leave following the birth of my daughter.', 'Pending Manager', -1);
  add(41, 'LT-CL', 1, 1, 1, 'College convocation ceremony.', 'Approved', -2);
  add(36, 'LT-CL', 9, 9, 1, 'Moving to a new apartment.', 'Pending Manager', -0.3);

  // HR-level actions for requests that moved past the manager stage.
  for (const req of leaveRequests) {
    if (req.status === 'Pending HR') {
      req.hrAction = undefined;
    } else if (req.status === 'Approved' && req.managerId) {
      req.hrAction = { by: 'Priya Sharma', at: iso(-1, 16, 20), note: 'Approved — balance and team calendar checked.' };
    }
  }
  leaveRequests[6].managerAction = { by: 'Arjun Mehta', at: iso(-2, 11, 15), note: 'Approved. Please complete the handover document.' };

  const leaveBalances: LeaveBalance[] = [];
  const leaveLedger: LeaveLedgerEntry[] = [];
  const ledgerSeq: Record<string, number> = {};

  const addLedger = (employeeId: string, leaveTypeId: string, date: string, description: string, delta: number, balance: number) => {
    const key = `${employeeId}|${leaveTypeId}`;
    ledgerSeq[key] = (ledgerSeq[key] || 0) + 1;
    leaveLedger.push({ id: `LED-${employeeId}-${leaveTypeId}-${String(ledgerSeq[key]).padStart(2, '0')}`, employeeId, leaveTypeId, date, description, delta, balanceAfter: Math.round(balance * 100) / 100 });
  };

  for (const employee of employees) {
    if (employee.status === 'Terminated') continue;
    for (const type of leaveTypes) {
      const carriedForward = type.id === 'LT-AL' ? [0, 4, 6, 8, 2][Math.floor(rng() * 5)] : type.id === 'LT-WL' ? [0, 1, 2][Math.floor(rng() * 3)] : 0;
      const base = type.annualQuota + carriedForward;
      const maxOpening = type.id === 'LT-AL' ? 6 : type.id === 'LT-SL' ? 3 : type.id === 'LT-CL' ? 2 : type.id === 'LT-WL' ? 1 : 0;
      const openingUsed = maxOpening ? Math.floor(float(0, maxOpening + 1)) : 0;
      let balance = base;

      if (base > 0) addLedger(employee.id, type.id, `${new Date().getFullYear()}-01-01`, `Opening balance (${type.annualQuota} accrued${carriedForward ? ` + ${carriedForward} carried forward` : ''})`, base, balance);
      if (openingUsed > 0) {
        balance -= openingUsed;
        addLedger(employee.id, type.id, `${new Date().getFullYear()}-${String(1 + Math.floor(rng() * 9)).padStart(2, '0')}-15`, 'Leave taken earlier in the year', -openingUsed, balance);
      }

      const approved = leaveRequests
        .filter((r) => r.employeeId === employee.id && r.leaveTypeId === type.id && r.status === 'Approved')
        .sort((a, b) => a.startDate.localeCompare(b.startDate));
      for (const req of approved) {
        balance -= req.durationDays;
        addLedger(employee.id, type.id, req.endDate, `Leave approved (${req.id}) — ${req.durationDays} day${req.durationDays === 1 ? '' : 's'}`, -req.durationDays, balance);
      }

      leaveBalances.push({
        id: `${employee.id}-${type.id}`,
        employeeId: employee.id,
        leaveTypeId: type.id,
        year: new Date().getFullYear(),
        accrued: type.annualQuota,
        carriedForward,
        adjustment: 0,
        used: Math.round((base - balance) * 100) / 100,
      });
    }
  }

  return { leaveTypes, leaveRequests, leaveBalances, leaveLedger };
}

export function approvedLeaveOn(leaveRequests: LeaveRequest[], employeeId: string, date: string) {
  return leaveRequests.find((r) => r.employeeId === employeeId && r.status === 'Approved' && r.startDate <= date && r.endDate >= date);
}

export function leaveName(employees: Employee[], id: string | null) {
  if (!id) return '—';
  const p = employees.find((x) => x.id === id);
  return p ? `${p.firstName} ${p.lastName}` : '—';
}

export { empId };
