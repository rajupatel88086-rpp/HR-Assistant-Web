import type { Role } from '../types';

export interface NavItem {
  path: string;
  labelKey: string;
  label: string;
  icon: string;
  roles: Role[] | 'all';
  group: string;
  keywords?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

const ALL: Role[] = ['super_admin', 'hr_admin', 'manager', 'employee', 'payroll_officer', 'recruiter', 'auditor', 'executive'];
const PEOPLE_FULL: Role[] = ['super_admin', 'hr_admin', 'manager', 'recruiter', 'payroll_officer', 'auditor', 'executive'];

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Super Admin',
  hr_admin: 'HR Admin',
  manager: 'Manager',
  employee: 'Employee',
  payroll_officer: 'Payroll Officer',
  recruiter: 'Recruiter',
  auditor: 'Auditor',
  executive: 'Executive',
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  super_admin: 'Full platform access, security, roles and integrations',
  hr_admin: 'People records, policies, payroll approval and compliance',
  manager: 'Team attendance, approvals, hiring and performance',
  employee: 'Self-service for leave, payslips, goals and benefits',
  payroll_officer: 'Salary structures, payroll runs, benefits and reports',
  recruiter: 'Requisitions, candidate pipeline, interviews and offers',
  auditor: 'Read-only access to compliance reports and audit trails',
  executive: 'Company-wide dashboards, headcount and cost analytics',
};

export const NAV: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { path: '/dashboard', label: 'Home', labelKey: 'nav.home', icon: 'LayoutDashboard', roles: ALL, group: 'Workspace', keywords: 'dashboard home overview' },
      { path: '/workspace', label: 'My Workspace', labelKey: 'nav.workspace', icon: 'UserCircle', roles: ALL, group: 'Workspace', keywords: 'profile self service payslip leave attendance my' },
      { path: '/assistant', label: 'Nova AI', labelKey: 'nav.assistant', icon: 'Sparkles', roles: ALL, group: 'Workspace', keywords: 'ai assistant ask policy draft' },
    ],
  },
  {
    label: 'People',
    items: [
      { path: '/employees', label: 'Employees', labelKey: 'nav.employees', icon: 'Users', roles: PEOPLE_FULL, group: 'People', keywords: 'directory employee people staff' },
      { path: '/org-chart', label: 'Org Chart', labelKey: 'nav.orgChart', icon: 'Network', roles: ['super_admin', 'hr_admin', 'executive', 'manager', 'recruiter', 'auditor'], group: 'People', keywords: 'hierarchy reporting structure' },
      { path: '/documents', label: 'Documents', labelKey: 'nav.documents', icon: 'FolderOpen', roles: ['super_admin', 'hr_admin', 'manager', 'payroll_officer', 'auditor', 'employee', 'recruiter'], group: 'People', keywords: 'files letters expiry esign' },
    ],
  },
  {
    label: 'Hire & Grow',
    items: [
      { path: '/recruitment', label: 'Recruitment', labelKey: 'nav.recruitment', icon: 'Briefcase', roles: ['super_admin', 'hr_admin', 'recruiter', 'manager', 'executive', 'auditor'], group: 'Hire & Grow', keywords: 'ats jobs candidates pipeline interviews offers hiring' },
      { path: '/onboarding', label: 'Onboarding', labelKey: 'nav.onboarding', icon: 'UserPlus', roles: ['super_admin', 'hr_admin', 'recruiter', 'manager', 'auditor'], group: 'Hire & Grow', keywords: 'new hire joining checklist preboarding' },
      { path: '/offboarding', label: 'Offboarding', labelKey: 'nav.offboarding', icon: 'UserMinus', roles: ['super_admin', 'hr_admin', 'manager', 'payroll_officer', 'auditor'], group: 'Hire & Grow', keywords: 'exit resignation clearance settlement fnf alumni' },
      { path: '/performance', label: 'Performance', labelKey: 'nav.performance', icon: 'Target', roles: ALL, group: 'Hire & Grow', keywords: 'goals okr review feedback one on one pip survey enps calibration' },
      { path: '/learning', label: 'Learning', labelKey: 'nav.learning', icon: 'GraduationCap', roles: ALL, group: 'Hire & Grow', keywords: 'lms courses training certificates skills' },
    ],
  },
  {
    label: 'Time & Pay',
    items: [
      { path: '/attendance', label: 'Attendance', labelKey: 'nav.attendance', icon: 'Clock', roles: ALL, group: 'Time & Pay', keywords: 'time clock shifts roster timesheet regularization overtime' },
      { path: '/leave', label: 'Leave', labelKey: 'nav.leave', icon: 'CalendarDays', roles: ALL, group: 'Time & Pay', keywords: 'pto time off holiday vacation sick calendar balance' },
      { path: '/payroll', label: 'Payroll', labelKey: 'nav.payroll', icon: 'Wallet', roles: ['super_admin', 'hr_admin', 'payroll_officer', 'executive', 'auditor'], group: 'Time & Pay', keywords: 'salary payslip run bank neft statutory reimbursement' },
      { path: '/benefits', label: 'Benefits', labelKey: 'nav.benefits', icon: 'HeartPulse', roles: ALL, group: 'Time & Pay', keywords: 'insurance health wellness enrollment dependents pf' },
      { path: '/expenses', label: 'Expenses', labelKey: 'nav.expenses', icon: 'ReceiptText', roles: ALL, group: 'Time & Pay', keywords: 'claims reimbursement travel receipts corporate card' },
    ],
  },
  {
    label: 'Engagement',
    items: [
      { path: '/announcements', label: 'Announcements', labelKey: 'nav.announcements', icon: 'Megaphone', roles: ALL, group: 'Engagement', keywords: 'news policies communications letters' },
      { path: '/helpdesk', label: 'Helpdesk', labelKey: 'nav.helpdesk', icon: 'LifeBuoy', roles: ALL, group: 'Engagement', keywords: 'tickets support sla knowledge base feedback' },
    ],
  },
  {
    label: 'Insights',
    items: [
      { path: '/analytics', label: 'Analytics', labelKey: 'nav.analytics', icon: 'ChartNoAxesCombined', roles: ['super_admin', 'hr_admin', 'executive', 'auditor', 'payroll_officer', 'recruiter', 'manager'], group: 'Insights', keywords: 'dashboards attrition headcount cost diversity' },
      { path: '/reports', label: 'Report Builder', labelKey: 'nav.reports', icon: 'TableProperties', roles: ['super_admin', 'hr_admin', 'executive', 'auditor', 'payroll_officer', 'recruiter', 'manager'], group: 'Insights', keywords: 'custom reports export csv xlsx pdf schedule api' },
      { path: '/compliance', label: 'Compliance', labelKey: 'nav.compliance', icon: 'ShieldCheck', roles: ['super_admin', 'hr_admin', 'auditor', 'executive', 'payroll_officer'], group: 'Insights', keywords: 'statutory posh grievance consent gdpr data retention' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { path: '/admin', label: 'Administration', labelKey: 'nav.admin', icon: 'Settings2', roles: ['super_admin', 'hr_admin', 'payroll_officer'], group: 'Administration', keywords: 'settings company workflow email templates roles integrations sandbox' },
      { path: '/audit', label: 'Audit Log', labelKey: 'nav.audit', icon: 'ScrollText', roles: ['super_admin', 'hr_admin', 'auditor'], group: 'Administration', keywords: 'audit log activity security history' },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV.flatMap((g) => g.items);

export function canAccess(role: Role, path: string) {
  const item = ALL_NAV_ITEMS.find((i) => i.path === path);
  if (!item) return true;
  return item.roles === 'all' || item.roles.includes(role);
}

export function navForRole(role: Role) {
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => i.roles === 'all' || i.roles.includes(role)) })).filter((g) => g.items.length > 0);
}

export function canViewSalary(role: Role) {
  return ['super_admin', 'hr_admin', 'payroll_officer'].includes(role);
}

export function canViewBank(role: Role) {
  return ['super_admin', 'hr_admin', 'payroll_officer'].includes(role);
}

export function canViewMedical(role: Role) {
  return ['super_admin', 'hr_admin', 'payroll_officer'].includes(role);
}

export function canApprovePayroll(role: Role) {
  return ['super_admin', 'hr_admin', 'executive'].includes(role);
}

export function canManagePeople(role: Role) {
  return ['super_admin', 'hr_admin', 'manager', 'recruiter'].includes(role);
}

export function canManageRecruitment(role: Role) {
  return ['super_admin', 'hr_admin', 'recruiter', 'manager'].includes(role);
}

export function isAdmin(role: Role) {
  return role === 'super_admin' || role === 'hr_admin';
}

export function isReadOnly(role: Role) {
  return role === 'auditor' || role === 'executive';
}

export const ROLE_OPTIONS: { value: Role; label: string }[] = (Object.keys(ROLE_LABELS) as Role[]).map((r) => ({ value: r, label: ROLE_LABELS[r] }));
