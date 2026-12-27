import type {
  AttendanceRecord,
  BenefitEnrollment,
  BenefitPlan,
  CorpCardTransaction,
  Employee,
  ExpenseClaim,
  LeaveRequest,
  PayrollRun,
  Payslip,
  SalaryRevision,
} from '../../types';
import { addDays, endOfMonth, monthLabel, parseISO, prevMonthKey } from '../../lib/utils';
import { calcPayslip, employerCostOf, makeSalaryStructure } from '../../lib/payroll';
import { d, iso } from './ctx';

export const EXPENSE_POLICY: Record<string, number> = {
  Travel: 10000,
  Meals: 1000,
  Hotel: 8000,
  Internet: 1500,
  Equipment: 15000,
  Mileage: 3000,
  'Per Diem': 2000,
  Other: 5000,
};

export const benefitPlans: BenefitPlan[] = [
  { id: 'BEN-H', name: 'Health Secure — Family Floater', category: 'Health', provider: 'MediAssist', description: 'Comprehensive hospitalisation cover for you, your spouse and up to two children. Includes OPD teleconsultation and annual health check-up.', employeeCostMonthly: 450, employerCostMonthly: 900, coverage: '₹5,00,000 family floater', eligibility: 'All confirmed employees and probationers', enrollmentOpen: true },
  { id: 'BEN-L', name: 'Life Shield Term Cover', category: 'Life', provider: 'HDFC Life', description: 'Term life insurance at 10× annual fixed pay with accidental death and disability rider.', employeeCostMonthly: 150, employerCostMonthly: 300, coverage: '10× annual CTC (min ₹25 L)', eligibility: 'All employees under 60 years', enrollmentOpen: true },
  { id: 'BEN-D', name: 'Dental Care Plus', category: 'Dental', provider: 'Star Health', description: 'Covers preventive cleanings, fillings, root canals and orthodontic consultations for employees and dependents.', employeeCostMonthly: 120, employerCostMonthly: 200, coverage: '₹50,000 per year', eligibility: 'All confirmed employees', enrollmentOpen: false },
  { id: 'BEN-V', name: 'Vision Plus', category: 'Vision', provider: 'MediAssist', description: 'Annual eye examination, lenses and frames allowance with discounts at partner opticians.', employeeCostMonthly: 80, employerCostMonthly: 150, coverage: '₹15,000 per year', eligibility: 'All employees', enrollmentOpen: true },
  { id: 'BEN-R', name: 'NPS Retirement Plan', category: 'Retirement', provider: 'HDFC Pension', description: 'Voluntary National Pension System contributions with an additional 10% employer match up to ₹1,000 per month.', employeeCostMonthly: 0, employerCostMonthly: 1000, coverage: 'Employee-chosen contribution + employer match', eligibility: 'All employees after confirmation', enrollmentOpen: true },
  { id: 'BEN-W', name: 'Wellness Wallet', category: 'Wellness', provider: 'NovaOrbit', description: 'Reimburse gym memberships, fitness devices, therapy sessions, nutrition consultations and wellness apps.', employeeCostMonthly: 0, employerCostMonthly: 800, coverage: '₹9,600 per year', eligibility: 'All employees', enrollmentOpen: true },
];

export function buildBenefitEnrollments(employees: Employee[]): BenefitEnrollment[] {
  const list: BenefitEnrollment[] = [];
  const active = employees.filter((e) => e.status !== 'Terminated');
  for (const employee of active) {
    const idx = Number(employee.id.slice(-4));
    if (idx % 9 !== 0 || idx === 5 || idx === 4) {
      list.push({
        id: `ENR-${employee.id}-H`,
        employeeId: employee.id,
        planId: 'BEN-H',
        status: idx % 13 === 0 && idx !== 5 ? 'Pending' : 'Enrolled',
        enrolledAt: iso(-150 + (idx % 30), 11, 10),
        dependents:
          idx === 4
            ? [
                { id: 'DEP-001', name: 'Kavita Mehta', relation: 'Spouse', dob: '1990-04-18', documentName: 'Aadhaar_Kavita.pdf', verified: true },
                { id: 'DEP-002', name: 'Aarav Mehta', relation: 'Child', dob: '2021-08-09', documentName: 'Birth_Certificate_Aarav.pdf', verified: true },
              ]
            : idx === 5
              ? [{ id: 'DEP-003', name: 'Sunita Nair', relation: 'Parent', dob: '1965-01-22', documentName: 'Aadhaar_Sunita.pdf', verified: true }]
              : idx === 19
                ? [{ id: 'DEP-004', name: 'Rutuja Kulkarni', relation: 'Spouse', dob: '1993-11-05', documentName: 'Aadhaar_Rutuja.pdf', verified: false }]
                : idx === 38
                  ? [{ id: 'DEP-005', name: 'Simran Bhatia', relation: 'Spouse', dob: '1988-07-12', documentName: 'Passport_Simran.pdf', verified: true }]
                  : [],
      });
    }
    if (idx % 11 !== 0) {
      list.push({ id: `ENR-${employee.id}-L`, employeeId: employee.id, planId: 'BEN-L', status: 'Enrolled', enrolledAt: iso(-150 + (idx % 25), 11, 20), dependents: [] });
    }
    if (idx % 4 === 0) {
      list.push({ id: `ENR-${employee.id}-W`, employeeId: employee.id, planId: 'BEN-W', status: 'Enrolled', enrolledAt: iso(-90 + (idx % 20), 15, 0), dependents: [] });
    }
  }
  return list;
}

const E = (employees: Employee[], idx: number) => employees[idx];

export function buildExpenseClaims(employees: Employee[], paidRunId: string): ExpenseClaim[] {
  const e = (i: number) => E(employees, i);
  const claims: ExpenseClaim[] = [];
  let n = 0;
  const add = (
    idx: number,
    category: ExpenseClaim['category'],
    title: string,
    amount: number,
    dateOff: number,
    status: ExpenseClaim['status'],
    receiptName: string,
    notes = '',
    extra: Partial<ExpenseClaim> = {}
  ) => {
    n++;
    const emp = e(idx);
    const limit = EXPENSE_POLICY[category] || 5000;
    const claim: ExpenseClaim = {
      id: `EXP-${String(n).padStart(3, '0')}`,
      employeeId: emp.id,
      category,
      title,
      date: d(dateOff),
      amount,
      currency: 'INR',
      receiptName,
      status,
      managerId: emp.managerId,
      policyLimit: limit,
      policyException: amount > limit,
      notes,
      submittedAt: iso(dateOff + 1, 14, 30),
      ...extra,
    };
    if (['Pending Finance', 'Approved', 'Paid', 'Rejected'].includes(status) && emp.managerId) {
      claim.managerAction = { by: `${employees.find((x) => x.id === emp.managerId)!.firstName} ${employees.find((x) => x.id === emp.managerId)!.lastName}`, at: iso(dateOff + 2, 11, 0) };
    }
    if (['Approved', 'Paid', 'Rejected'].includes(status)) {
      claim.financeAction = { by: 'Vikram Desai', at: iso(dateOff + 3, 16, 0), note: status === 'Rejected' ? 'Amount exceeds the approved campaign budget for this quarter.' : 'Policy checked and approved.' };
    }
    if (status === 'Paid') claim.paidInRunId = paidRunId;
    claims.push(claim);
  };

  add(5, 'Travel', 'Client visit cab fares — November', 2450, -22, 'Paid', 'Uber_receipts_Nov.pdf', 'Three client meetings across Bengaluru.', { ocrScanned: true, merchant: 'Uber India' });
  add(5, 'Internet', 'Design tool subscription', 1499, -3, 'Pending Manager', 'Figma_invoice_Nov.pdf', 'Monthly Figma Professional seat for client workshops.');
  add(19, 'Travel', 'AWS re:Invent — airport transfers', 8500, -2, 'Pending Manager', 'Airport_cab_receipt.pdf', 'Airport transfers for the conference in Las Vegas.', { ocrScanned: true, merchant: 'Ola Cabs' });
  add(20, 'Travel', 'Team offsite cab', 3200, -9, 'Approved', 'Offsite_cabs.jpg', 'Two cabs for the design sprint offsite.', { ocrScanned: true, merchant: 'BluSmart' });
  add(25, 'Internet', 'Home broadband reimbursement', 1199, -4, 'Pending Manager', 'ACT_bill_Nov.pdf', 'Monthly broadband bill while working from home.');
  add(26, 'Meals', 'Team dinner — release milestone', 1450, -1, 'Pending Manager', 'Cafe_Lamhe_bill.jpg', 'Team dinner for 6 engineers after the Atlas API release.', { ocrScanned: true, merchant: 'Cafe Lamhe' });
  add(21, 'Other', 'KubeCon conference ticket', 7500, -10, 'Pending Finance', 'KubeCon_ticket.pdf', 'Early-bird conference pass for platform upskilling.');
  add(34, 'Other', 'User research participant incentives', 5000, -7, 'Approved', 'Incentive_payouts.xlsx', 'Amazon vouchers for 10 research participants.');
  add(38, 'Meals', 'Client dinner — Mumbai', 4200, -18, 'Paid', 'Client_dinner_receipt.jpg', 'Dinner with the Thermax leadership team.', { merchant: 'Bastian' });
  add(0, 'Travel', 'Board meeting travel — Delhi', 18400, -24, 'Paid', 'IndiGo_boarding.pdf', 'Return airfare and airport transfer for the board meeting.', { merchant: 'IndiGo' });
  add(30, 'Mileage', 'Mileage — client workshop visit', 760, -5, 'Pending Manager', 'Odometer_photo.png', '190 km round trip at ₹4 per km.');
  add(44, 'Other', 'LinkedIn campaign boost', 6000, -12, 'Rejected', 'LinkedIn_invoice.pdf', 'Extra boost for the product launch campaign.', { policyException: true });
  add(39, 'Per Diem', 'Client onsite — Delhi', 2000, -30, 'Paid', 'PerDiem_Delhi.pdf', 'Two-day per diem for the enterprise onboarding.');
  add(22, 'Meals', 'Team breakfast — sprint demo', 890, -16, 'Paid', 'Breakfast_bill.jpg', 'Breakfast for the engineering team after the sprint demo.');
  return claims;
}

export function buildCorpCards(employees: Employee[]): CorpCardTransaction[] {
  return [
    { id: 'CCT-001', cardHolderId: employees[4].id, merchant: 'Google Workspace', date: d(-6), amount: 4800, status: 'Matched', matchedClaimId: 'EXP-004' },
    { id: 'CCT-002', cardHolderId: employees[38].id, merchant: 'IndiGo Airlines', date: d(-5), amount: 12400, status: 'Unmatched' },
    { id: 'CCT-003', cardHolderId: employees[44].id, merchant: 'LinkedIn Ads', date: d(-4), amount: 20000, status: 'Reconciled', matchedClaimId: 'EXP-012' },
    { id: 'CCT-004', cardHolderId: employees[10].id, merchant: 'Taj Hotels', date: d(-3), amount: 18600, status: 'Unmatched' },
  ];
}

export const salaryRevisions: SalaryRevision[] = [
  { id: 'REV-001', employeeId: 'EMP-0021', effectiveDate: d(-70), previousCtc: 2700000, newCtc: 3200000, reason: 'Promotion to Senior Frontend Engineer', approvedBy: 'Priya Sharma', createdAt: iso(-75, 12) },
  { id: 'REV-002', employeeId: 'EMP-0020', effectiveDate: d(-90), previousCtc: 3000000, newCtc: 3400000, reason: 'Market correction and expanded ownership of platform services', approvedBy: 'Aditya Rao', createdAt: iso(-95, 16) },
  { id: 'REV-003', employeeId: 'EMP-0039', effectiveDate: d(-120), previousCtc: 3100000, newCtc: 3500000, reason: 'Regional Sales Manager — additional enterprise accounts', approvedBy: 'Meera Kapoor', createdAt: iso(-126, 10) },
  { id: 'REV-004', employeeId: 'EMP-0034', effectiveDate: d(-150), previousCtc: 3300000, newCtc: 3800000, reason: 'Promotion to Senior Product Manager', approvedBy: 'Priya Sharma', createdAt: iso(-156, 11) },
  { id: 'REV-005', employeeId: 'EMP-0014', effectiveDate: d(-60), previousCtc: 1400000, newCtc: 1600000, reason: 'Annual increment — exceeds expectations', approvedBy: 'Priya Sharma', createdAt: iso(-65, 15) },
];

export function buildPayrollRuns(
  employees: Employee[],
  enrollments: BenefitEnrollment[],
  claims: ExpenseClaim[],
  attendance: AttendanceRecord[],
  leaveRequests: LeaveRequest[]
): PayrollRun[] {
  const eligible = employees.filter((e) => e.status !== 'Terminated');
  const runs: PayrollRun[] = [];
  const months = [prevMonthKey(d(0), -2), prevMonthKey(d(0), -1), prevMonthKey(d(0), 0)];

  for (const [mIdx, month] of months.entries()) {
    const isCurrent = mIdx === months.length - 1;
    const end = endOfMonth(`${month}-01`);
    const daysInMonth = parseISO(end).getDate();
    const payslips: Payslip[] = [];

    for (const employee of eligible) {
      if (isCurrent && employee.joinDate > end) continue;
      const structure = makeSalaryStructure(employee.id, employee.ctcAnnual, employee.joinDate);
      const benefitDeduction = enrollments
        .filter((en) => en.employeeId === employee.id && en.status === 'Enrolled')
        .reduce((acc, en) => acc + (benefitPlans.find((p) => p.id === en.planId)?.employeeCostMonthly || 0), 0);

      let lopDays = 0;
      let overtimeMins = 0;
      let reimbursement = 0;
      if (isCurrent) {
        lopDays = leaveRequests
          .filter((r) => r.employeeId === employee.id && r.status === 'Approved' && r.startDate.startsWith(month) && !r.endDate.startsWith(prevMonthKey(`${month}-01`, -1)))
          .filter((r) => r.leaveTypeId === 'LT-UL')
          .reduce((acc, r) => acc + r.durationDays, 0);
        overtimeMins = Math.min(600, attendance.filter((a) => a.employeeId === employee.id && a.date.startsWith(month)).reduce((acc, a) => acc + a.overtimeMins, 0));
        reimbursement = claims.filter((c) => c.employeeId === employee.id && c.status === 'Approved' && !c.paidInRunId).reduce((acc, c) => acc + c.amount, 0);
      }
      payslips.push(calcPayslip(employee, structure, { daysInMonth, lopDays, overtimeMins, reimbursement, benefitDeduction, overtimeMultiplier: 1.5 }));
    }

    const totals = payslips.reduce(
      (acc, slip) => {
        const employee = eligible.find((e) => e.id === slip.employeeId)!;
        const structure = makeSalaryStructure(employee.id, employee.ctcAnnual, employee.joinDate);
        return {
          gross: acc.gross + slip.grossEarnings,
          deductions: acc.deductions + slip.totalDeductions,
          net: acc.net + slip.netPay,
          cost: acc.cost + employerCostOf(structure, slip),
        };
      },
      { gross: 0, deductions: 0, net: 0, cost: 0 }
    );

    runs.push({
      id: `PR-${month}`,
      month,
      periodLabel: monthLabel(month),
      payDate: addDays(end, 2),
      cutoffDate: `${month}-25`,
      status: isCurrent ? 'Draft' : 'Locked',
      createdAt: isCurrent ? iso(-1, 10, 15) : iso(-40 - (months.length - 1 - mIdx) * 30, 10, 0),
      createdBy: 'Vikram Desai',
      submittedBy: isCurrent ? undefined : 'Vikram Desai',
      approvedBy: isCurrent ? undefined : 'Priya Sharma',
      approvedAt: isCurrent ? undefined : iso(-35 - (months.length - 1 - mIdx) * 30, 15, 20),
      lockedAt: isCurrent ? undefined : iso(-33 - (months.length - 1 - mIdx) * 30, 17, 0),
      employeeCount: payslips.length,
      totalGross: totals.gross,
      totalDeductions: totals.deductions,
      totalNet: totals.net,
      totalEmployerCost: totals.cost,
      payslips,
      notes: isCurrent ? 'Auto-picked overtime, loss of pay, benefit deductions and approved reimbursements. Review before submitting for approval.' : 'Processed and locked. Bank file generated and payslips published.',
    });
  }
  return runs;
}
