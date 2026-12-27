import type {
  AppSettings,
  CostCenter,
  Department,
  Employee,
  LegalEntity,
  Location,
  UserAccount,
} from '../../types';
import { empId } from './ctx';

export const settings: AppSettings = {
  companyName: 'NovaOrbit Technologies',
  legalName: 'NovaOrbit Technologies Private Limited',
  supportEmail: 'people@novaorbit.in',
  currency: 'INR',
  secondaryCurrency: 'USD',
  financialYearStart: 'April 1',
  workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
  probationMonths: 6,
  weeklyHourLimit: 48,
  dailyHourLimit: 9,
  overtimeCapWeekly: 10,
  overtimeMultiplier: 1.5,
  standardHoursPerDay: 8,
  leaveCarryForwardMax: 10,
  defaultLanguage: 'en',
  payrollCutoffDay: 25,
  pfRate: 12,
  professionalTax: 200,
  sessionTimeoutMinutes: 15,
  maxLoginAttempts: 5,
  lockoutMinutes: 15,
  otpValidityMinutes: 5,
  companyAddress: '4th Floor, Orbit Tower, Outer Ring Road, Bengaluru, Karnataka 560103',
  companyTaxId: 'AAECN4821K',
  companyPhone: '+91 80 4712 8800',
  brandColor: '#4f46e5',
};

export const departments: Department[] = [
  { id: 'DEPT-EXEC', name: 'Executive Office', headId: empId(0), costCenter: 'CC-EXEC', color: '#6366f1' },
  { id: 'DEPT-ENG', name: 'Engineering', headId: empId(8), costCenter: 'CC-ENG', color: '#4f46e5' },
  { id: 'DEPT-PROD', name: 'Product & Design', headId: empId(9), costCenter: 'CC-PROD', color: '#0ea5e9' },
  { id: 'DEPT-PEOPLE', name: 'People & Culture', headId: empId(2), costCenter: 'CC-PPLC', color: '#ec4899' },
  { id: 'DEPT-FIN', name: 'Finance & Legal', headId: empId(11), costCenter: 'CC-FIN', color: '#10b981' },
  { id: 'DEPT-SALES', name: 'Sales', headId: empId(10), costCenter: 'CC-SALES', color: '#f59e0b' },
  { id: 'DEPT-MKT', name: 'Marketing', headId: empId(44), costCenter: 'CC-MKT', color: '#f97316' },
  { id: 'DEPT-CS', name: 'Customer Success', headId: empId(48), costCenter: 'CC-CS', color: '#14b8a6' },
  { id: 'DEPT-IT', name: 'IT & Security', headId: empId(1), costCenter: 'CC-IT', color: '#64748b' },
  { id: 'DEPT-OPS', name: 'Operations', headId: empId(52), costCenter: 'CC-OPS', color: '#8b5cf6' },
];

export const locations: Location[] = [
  { id: 'LOC-BLR', name: 'Bengaluru HQ', city: 'Bengaluru', country: 'India', address: 'Orbit Tower, Outer Ring Road, Bengaluru 560103', timezone: 'Asia/Kolkata' },
  { id: 'LOC-MUM', name: 'Mumbai Office', city: 'Mumbai', country: 'India', address: 'WeWork Enam Sambhav, BKC, Mumbai 400051', timezone: 'Asia/Kolkata' },
  { id: 'LOC-GGN', name: 'Gurugram Office', city: 'Gurugram', country: 'India', address: 'Tower B, Cyber Hub, DLF Phase 2, Gurugram 122002', timezone: 'Asia/Kolkata' },
  { id: 'LOC-PUNE', name: 'Pune Studio', city: 'Pune', country: 'India', address: 'Panchshil Business Park, Baner, Pune 411045', timezone: 'Asia/Kolkata' },
  { id: 'LOC-REM', name: 'Remote — India', city: 'Distributed', country: 'India', address: 'Work from anywhere in India', timezone: 'Asia/Kolkata' },
];

export const legalEntities: LegalEntity[] = [
  { id: 'LE-IN', name: 'NovaOrbit Technologies Private Limited', country: 'India', taxId: 'AAECN4821K', locations: 5 },
  { id: 'LE-SG', name: 'NovaOrbit Pte. Ltd.', country: 'Singapore', taxId: '202318422K', locations: 0 },
  { id: 'LE-US', name: 'NovaOrbit Inc.', country: 'United States', taxId: '88-3041122', locations: 0 },
];

export const costCenters: CostCenter[] = [
  { id: 'CC-EXEC', code: 'CC-100', name: 'Executive Office', ownerId: empId(0), budget: 42000000 },
  { id: 'CC-ENG', code: 'CC-200', name: 'Engineering', ownerId: empId(8), budget: 148000000 },
  { id: 'CC-PROD', code: 'CC-210', name: 'Product & Design', ownerId: empId(9), budget: 52000000 },
  { id: 'CC-PPLC', code: 'CC-220', name: 'People & Culture', ownerId: empId(2), budget: 24000000 },
  { id: 'CC-FIN', code: 'CC-230', name: 'Finance & Legal', ownerId: empId(11), budget: 26000000 },
  { id: 'CC-SALES', code: 'CC-240', name: 'Sales', ownerId: empId(10), budget: 64000000 },
  { id: 'CC-MKT', code: 'CC-250', name: 'Marketing', ownerId: empId(44), budget: 28000000 },
  { id: 'CC-CS', code: 'CC-260', name: 'Customer Success', ownerId: empId(48), budget: 30000000 },
  { id: 'CC-IT', code: 'CC-270', name: 'IT & Security', ownerId: empId(1), budget: 18000000 },
  { id: 'CC-OPS', code: 'CC-280', name: 'Operations', ownerId: empId(52), budget: 14000000 },
];

export const employees: Employee[] = [];

export const accounts: UserAccount[] = [];

