import type { Employee, Payslip, PayslipLine, SalaryStructure } from '../types';

export function makeSalaryStructure(employeeId: string, ctcAnnual: number, effectiveDate: string): SalaryStructure {
  const monthly = ctcAnnual / 12;
  const basic = Math.round(monthly * 0.4);
  const hra = Math.round(basic * 0.4);
  const conveyance = 1600;
  const otherAllowance = 0;
  const specialAllowance = Math.max(0, Math.round(monthly - basic - hra - conveyance - otherAllowance));
  const pfEmployee = Math.min(1800, Math.round(basic * 0.12));
  const pfEmployer = pfEmployee;
  const professionalTax = basic >= 15000 ? 200 : 0;
  const tds = Math.max(0, Math.round(((ctcAnnual - 700000) * 0.06) / 12));
  const insurance = 450;
  return {
    employeeId,
    effectiveDate,
    basic,
    hra,
    specialAllowance,
    conveyance,
    otherAllowance,
    pfEmployee,
    pfEmployer,
    professionalTax,
    tds,
    insurance,
  };
}

export function structureGross(s: SalaryStructure) {
  return s.basic + s.hra + s.specialAllowance + s.conveyance + s.otherAllowance;
}

export function structureDeductions(s: SalaryStructure, benefitDeduction = 0) {
  return s.pfEmployee + s.professionalTax + s.tds + s.insurance + benefitDeduction;
}

export function annualCtcFromStructure(s: SalaryStructure) {
  const gratuity = s.basic * 0.0481;
  return Math.round((structureGross(s) + s.pfEmployer + gratuity) * 12);
}

export interface PayslipInput {
  daysInMonth: number;
  lopDays: number;
  overtimeMins: number;
  reimbursement: number;
  benefitDeduction: number;
  overtimeMultiplier: number;
}

export function calcPayslip(emp: Employee, s: SalaryStructure, input: PayslipInput): Payslip {
  const grossFull = structureGross(s);
  const lopDays = Math.max(0, Math.min(input.daysInMonth, input.lopDays));
  const perDay = grossFull / input.daysInMonth;
  const lopAmount = Math.round(perDay * lopDays);
  const otHours = input.overtimeMins / 60;
  const otPay = Math.round((s.basic / (22 * 8)) * otHours * input.overtimeMultiplier);
  const reimbursement = Math.round(input.reimbursement);
  const grossEarnings = grossFull - lopAmount + otPay + reimbursement;
  const benefitDeduction = Math.round(input.benefitDeduction);
  const totalDeductions = structureDeductions(s, benefitDeduction);
  const netPay = Math.max(0, grossEarnings - totalDeductions);
  const lines: PayslipLine[] = [
    { label: 'Basic Salary', amount: s.basic, type: 'earning' },
    { label: 'House Rent Allowance', amount: s.hra, type: 'earning' },
    { label: 'Special Allowance', amount: s.specialAllowance, type: 'earning' },
    { label: 'Conveyance Allowance', amount: s.conveyance, type: 'earning' },
  ];
  if (s.otherAllowance) lines.push({ label: 'Other Allowance', amount: s.otherAllowance, type: 'earning' });
  if (lopAmount) lines.push({ label: `Loss of Pay (${lopDays} day${lopDays > 1 ? 's' : ''})`, amount: -lopAmount, type: 'earning' });
  if (otPay) lines.push({ label: 'Overtime Pay', amount: otPay, type: 'earning' });
  if (reimbursement) lines.push({ label: 'Reimbursements', amount: reimbursement, type: 'earning' });
  lines.push({ label: 'Provident Fund (Employee)', amount: s.pfEmployee, type: 'deduction' });
  if (s.professionalTax) lines.push({ label: 'Professional Tax', amount: s.professionalTax, type: 'deduction' });
  if (s.tds) lines.push({ label: 'Tax Deducted at Source', amount: s.tds, type: 'deduction' });
  if (s.insurance) lines.push({ label: 'Group Medical Insurance', amount: s.insurance, type: 'deduction' });
  if (benefitDeduction) lines.push({ label: 'Benefit Plan Contributions', amount: benefitDeduction, type: 'deduction' });

  return {
    employeeId: emp.id,
    daysPayable: input.daysInMonth - lopDays,
    lopDays,
    overtimePay: otPay,
    reimbursement,
    grossEarnings,
    totalDeductions,
    netPay,
    lines,
  };
}

export function employerCostOf(s: SalaryStructure, slip: Payslip) {
  const gratuity = Math.round(s.basic * 0.0481);
  return slip.grossEarnings + s.pfEmployer + gratuity;
}
