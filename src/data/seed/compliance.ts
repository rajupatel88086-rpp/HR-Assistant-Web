import type { ComplianceItem, ConsentRecord, Employee, GrievanceCase } from '../../types';
import { d, iso } from './ctx';

export function buildComplianceItems(employees: Employee[]): ComplianceItem[] {
  const id = (i: number) => employees[i].id;
  return [
    { id: 'COMP-001', title: 'PF ECR filing — November', category: 'Statutory', dueDate: d(4), ownerId: id(3), status: 'Due Soon', notes: 'Upload ECR and pay PF contributions for 54 employees. Challan generation after approval.', recurrence: 'Monthly' },
    { id: 'COMP-002', title: 'Professional Tax return — Karnataka', category: 'Statutory', dueDate: d(9), ownerId: id(3), status: 'Upcoming', notes: 'File PT return and remit ₹200 per eligible employee for November.', recurrence: 'Monthly' },
    { id: 'COMP-003', title: 'TDS payment & 24Q filing — Q3', category: 'Statutory', dueDate: d(16), ownerId: id(11), status: 'Upcoming', notes: 'Deposit TDS deducted on salaries and file Form 24Q for Q3 FY.', recurrence: 'Quarterly' },
    { id: 'COMP-004', title: 'GSTR-3B filing — November', category: 'Statutory', dueDate: d(-2), ownerId: id(17), status: 'Overdue', notes: 'Return prepared; awaiting input tax credit reconciliation from the APAC entity.', recurrence: 'Monthly' },
    { id: 'COMP-005', title: 'POSH annual report to District Officer', category: 'Statutory', dueDate: d(32), ownerId: id(2), status: 'Upcoming', notes: 'Compile number of complaints received, disposed and pending for the calendar year.', recurrence: 'Annual' },
    { id: 'COMP-006', title: 'Group medical insurance renewal', category: 'Contract', dueDate: d(21), ownerId: id(2), status: 'Upcoming', notes: 'MediAssist renewal quote received. Compare with two alternate insurers before renewal.', recurrence: 'Annual' },
    { id: 'COMP-007', title: 'ISO 27001 surveillance audit', category: 'License', dueDate: d(60), ownerId: id(1), status: 'Upcoming', notes: 'Stage 2 surveillance audit. Evidence pack for access reviews and incident logs is in progress.', recurrence: 'Annual' },
    { id: 'COMP-008', title: 'Shop & Establishment licence renewal', category: 'License', dueDate: d(48), ownerId: id(52), status: 'Upcoming', notes: 'Renew the Bengaluru HQ licence for 2027. Documents submitted to the labour department.', recurrence: 'Annual' },
    { id: 'COMP-009', title: 'Fire safety audit — Bengaluru HQ', category: 'License', dueDate: d(-12), ownerId: id(52), status: 'Completed', notes: 'Audit completed. Two recommendations on extinguisher signage closed within a week.', recurrence: 'Annual' },
    { id: 'COMP-010', title: 'Vendor MSA renewal — AWS', category: 'Contract', dueDate: d(-20), ownerId: id(1), status: 'Completed', notes: 'Executed the renewed master service agreement with updated data processing addendum.', recurrence: 'Annual' },
    { id: 'COMP-011', title: 'Minimum wages revision review', category: 'Statutory', dueDate: d(75), ownerId: id(2), status: 'Upcoming', notes: 'Review the revised Karnataka minimum wages notification and confirm all contract staff are compliant.', recurrence: 'Annual' },
  ];
}

export function buildGrievanceCases(employees: Employee[]): GrievanceCase[] {
  const id = (i: number) => employees[i].id;
  return [
    {
      id: 'CASE-001', type: 'POSH', title: 'Workplace harassment complaint — Sales team', description: 'Complainant alleges repeated unwelcome comments and messages from a colleague during and after a client dinner. Complainant has requested anonymity and is being supported by the IC external advisor.',
      anonymous: true, reporterId: null, assignedTo: id(2), severity: 'High', status: 'Investigating', createdAt: iso(-8, 14, 0), updatedAt: iso(-1, 16, 30),
      timeline: [
        { date: iso(-8, 14, 30), note: 'Complaint received through the IC confidential channel. Acknowledgement sent within 24 hours.', by: 'Priya Sharma' },
        { date: iso(-6, 11, 0), note: 'Interim measure: respondent reassigned to a separate account team, with no contact with the complainant.', by: 'Priya Sharma' },
        { date: iso(-3, 15, 0), note: 'First witness interview completed. Meeting notes sealed and shared only with IC members.', by: 'Aisha Siddiqui' },
        { date: iso(-1, 16, 30), note: 'Respondent’s statement recorded. Final report drafting in progress; target completion within 60 days of complaint.', by: 'Priya Sharma' },
      ],
    },
    {
      id: 'CASE-002', type: 'Whistleblower', title: 'Concern about vendor approval process', description: 'Anonymous report alleges that a vendor was shortlisted without the required three competitive quotes. Requesting an independent review of procurement records for Q3.',
      anonymous: true, reporterId: null, assignedTo: id(7), severity: 'Medium', status: 'Open', createdAt: iso(-3, 10, 20), updatedAt: iso(-3, 10, 20),
      timeline: [{ date: iso(-3, 10, 30), note: 'Case opened under restricted access. Procurement records requested from Finance.', by: 'Neha Kulkarni' }],
    },
    {
      id: 'CASE-003', type: 'Grievance', title: 'Team workload distribution concern', description: 'Employee raised concern about uneven on-call and production-support load in the backend squad after a teammate’s exit.',
      anonymous: false, reporterId: id(25), assignedTo: id(2), severity: 'Low', status: 'Resolved', createdAt: iso(-35, 9, 30), updatedAt: iso(-24, 17, 0),
      timeline: [
        { date: iso(-35, 10, 0), note: 'Grievance acknowledged and 1:1 scheduled with employee.', by: 'Priya Sharma' },
        { date: iso(-30, 11, 0), note: 'Met with the employee and engineering manager. Agreed to rebalance on-call rotation and publish the roster two weeks in advance.', by: 'Priya Sharma' },
        { date: iso(-24, 17, 0), note: 'New on-call rotation published and confirmed by the team. Employee confirmed the concern is resolved.', by: 'Priya Sharma' },
      ],
      resolution: 'On-call rotation rebalanced across 6 engineers with two-week advance visibility. Follow-up check-in scheduled after 30 days.',
    },
  ];
}

export function buildConsents(employees: Employee[]): ConsentRecord[] {
  return employees
    .filter((e) => e.status !== 'Terminated')
    .map((emp) => {
      const idx = Number(emp.id.slice(-4)) - 1;
      return {
        employeeId: emp.id,
        essential: true,
        payroll: true,
        analytics: idx % 5 !== 0 || emp.id === 'EMP-0006',
        marketing: idx % 3 === 0,
        updatedAt: iso(-100 + (idx % 50), 11, 0),
        erasureRequested: idx === 14 ? 'Pending' : idx === 53 ? 'Completed' : 'None',
        correctionRequested: idx === 41 ? true : undefined,
      } as ConsentRecord;
    });
}
