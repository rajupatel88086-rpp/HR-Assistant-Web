import type { StateCreator } from 'zustand';
import type { AppStore } from './types';
import type {
  ApiWebhook,
  AppSettings,
  DocumentFile,
  EmailTemplate,
  Employee,
  EmployeeStatus,
  OffboardingRecord,
  OnboardingRecord,
  OnboardingTask,
  OnboardingTemplate,
  ProfileChangeRequest,
  Role,
  UserAccount,
  WorkflowDef,
} from '../types';
import { addDays, fullName, tenureYears, todayISO, uid } from '../lib/utils';
import { actorOf, hashPin, makeAudit, makeNotifications, makeSalt, accountForEmployee } from './helpers';

export interface AddEmployeeInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  gender?: 'Male' | 'Female' | 'Other';
  dob?: string;
  departmentId: string;
  designation: string;
  locationId: string;
  managerId?: string | null;
  employmentType?: Employee['employmentType'];
  workMode?: Employee['workMode'];
  joinDate: string;
  ctcAnnual: number;
  status?: EmployeeStatus;
  grade?: string;
  role?: Role | 'none';
  shiftId?: string;
  skills?: string[];
}

export interface PeopleSlice {
  addEmployee: (input: AddEmployeeInput) => Promise<{ ok: boolean; id?: string; message?: string; pin?: string }>;
  updateEmployee: (id: string, patch: Partial<Employee>) => void;
  bulkAddEmployees: (rows: AddEmployeeInput[]) => Promise<number>;
  requestProfileUpdate: (employeeId: string, nonSensitive: Partial<Employee>, sensitive: Record<string, string>) => void;
  reviewProfileRequest: (id: string, decision: 'Approved' | 'Rejected') => void;
  uploadDocument: (input: { employeeId: string; name: string; category: DocumentFile['category']; fileName: string; sizeKb?: number; expiryDate?: string; confidential?: boolean }) => void;
  signDocument: (id: string, signatureName: string) => void;
  deleteDocument: (id: string) => void;
  toggleOnboardingTask: (recordId: string, taskId: string) => void;
  sendOnboardingReminder: (recordId: string) => void;
  sendWelcomeEmail: (recordId: string) => void;
  saveOnboardingTemplate: (template: OnboardingTemplate) => void;
  uploadOnboardingDocument: (recordId: string, name: string) => void;
  signOnboardingTask: (recordId: string, taskId: string, signatureName: string) => void;
  startOffboarding: (input: { employeeId: string; resignationDate: string; lastWorkingDay: string; reason: string }) => { ok: boolean; message?: string; id?: string };
  toggleOffboardingTask: (recordId: string, taskId: string) => void;
  submitExitInterview: (recordId: string, data: { reasonCategory: string; rating: number; wouldRecommend: boolean; managerRating: number; comments: string }) => void;
  deactivateAccess: (recordId: string) => void;
  calculateSettlement: (recordId: string) => void;
  paySettlement: (recordId: string) => void;
  generateOffboardingLetters: (recordId: string) => void;
  completeOffboarding: (recordId: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  addDepartment: (input: { name: string; costCenter: string; color: string }) => void;
  addLocation: (input: { name: string; city: string; country: string; address: string }) => void;
  addCostCenter: (input: { code: string; name: string; budget: number; ownerId?: string }) => void;
  addLegalEntity: (input: { name: string; country: string; taxId: string }) => void;
  saveWorkflow: (wf: WorkflowDef) => void;
  toggleWorkflow: (id: string) => void;
  saveEmailTemplate: (tpl: EmailTemplate) => void;
  toggleIntegration: (id: string) => void;
  saveApiWebhook: (wh: ApiWebhook) => void;
  toggleApiWebhook: (id: string) => void;
  updateAccountRole: (accountId: string, role: Role) => void;
  unlockAccount: (accountId: string) => void;
  toggleAccountActive: (accountId: string) => void;
  resetAccountPin: (accountId: string) => Promise<{ ok: boolean; pin?: string; message?: string }>;
}

function nextEmployeeId(employees: Employee[]) {
  const max = employees.reduce((acc, e) => Math.max(acc, Number(e.id.replace(/\D/g, '')) || 0), 0);
  return `EMP-${String(max + 1).padStart(4, '0')}`;
}

function makeTaskSet(completed: string[] = [], signed: string[] = []): OffboardingRecord['tasks'] {
  const items: [string, OffboardingRecord['tasks'][number]['category'], string][] = [
    ['Return laptop, charger and access cards', 'Assets', 'IT'],
    ['Revoke production and cloud access', 'Access', 'IT'],
    ['Deactivate email, SSO and HRIS accounts on LWD', 'Access', 'IT'],
    ['Knowledge transfer sessions and handover document', 'Knowledge Transfer', 'Reporting Manager'],
    ['Close or reassign active projects and tickets', 'Knowledge Transfer', 'Reporting Manager'],
    ['Complete exit interview', 'Exit Interview', 'HR'],
    ['Full and final settlement calculation', 'Settlement', 'Finance'],
    ['Clear expense advances and corporate card dues', 'Settlement', 'Finance'],
  ];
  return items.map(([title, category, owner], i) => ({ id: `OB-T${i + 1}`, title, category, owner, completed: completed.includes(title) }));
}

function cloneTasksForRecord(template: OnboardingTemplate): OnboardingTask[] {
  return template.tasks.map((task) => ({
    ...task,
    id: uid('ot'),
    completed: false,
    completedAt: undefined,
    signedBy: undefined,
  }));
}

function addAudit(s: AppStore, action: Parameters<typeof makeAudit>[1], entity: string, description: string, extra?: Parameters<typeof makeAudit>[4]) {
  return [makeAudit(s, action, entity, description, extra), ...s.auditLog];
}

export const createPeopleSlice: StateCreator<AppStore, [], [], PeopleSlice> = (set, get) => ({
  addEmployee: async (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!['super_admin', 'hr_admin'].includes(actor.actorRole)) return { ok: false, message: 'Only HR Admin or Super Admin can add employees.' };
    if (!input.firstName || !input.lastName || !input.email || !input.departmentId || !input.joinDate) return { ok: false, message: 'Please fill all required fields.' };
    if (state.employees.some((e) => e.email.toLowerCase() === input.email.toLowerCase())) return { ok: false, message: 'An employee with this email already exists.' };
    const id = nextEmployeeId(state.employees);
    const dept = state.departments.find((d) => d.id === input.departmentId);
    const idx = state.employees.length;
    const base: Employee = {
      id, firstName: input.firstName.trim(), lastName: input.lastName.trim(), email: input.email.trim().toLowerCase(), personalEmail: input.email.trim().toLowerCase(),
      phone: input.phone || '+91 90000 00000', gender: input.gender || 'Other', dob: input.dob || '1995-01-01', bloodGroup: 'O+', maritalStatus: 'Single', nationality: 'Indian',
      status: input.status || (input.joinDate > todayISO() ? 'Probation' : 'Probation'), departmentId: input.departmentId, designation: input.designation || 'Associate',
      grade: input.grade || (input.ctcAnnual >= 3500000 ? 'M4' : input.ctcAnnual >= 1800000 ? 'P3' : 'P1'), locationId: input.locationId || state.locations[0].id,
      legalEntityId: 'LE-IN', costCenterId: dept?.costCenter || 'CC-EXEC', managerId: input.managerId || null, employmentType: input.employmentType || 'Full-time',
      workMode: input.workMode || 'Office', shiftId: input.shiftId || 'SHIFT-GEN', joinDate: input.joinDate, ctcAnnual: input.ctcAnnual,
      address: '—', city: state.locations.find((l) => l.id === input.locationId)?.city || 'Bengaluru', state: 'Karnataka', pincode: '000000',
      emergencyName: 'Not provided', emergencyRelation: '—', emergencyPhone: '—', bankName: '—', bankAccount: '', bankIfsc: '—', pan: '', uan: '',
      education: [], certifications: [], skills: input.skills || [], customFields: {}, avatarHue: (idx * 43 + 18) % 360, isManager: false,
    };
    let newAccount: UserAccount | null = null;
    let oneTimePin: string | undefined;
    if (input.role && input.role !== 'none') {
      oneTimePin = String(Math.floor(1000 + Math.random() * 9000));
      const salt = makeSalt();
      const pinHash = await hashPin(oneTimePin, salt);
      newAccount = {
        id: `USR-${String(state.accounts.length + 1).padStart(3, '0')}`, employeeId: id, role: input.role, loginId: base.email, failedAttempts: 0,
        mfaEnabled: input.role === 'hr_admin' || input.role === 'super_admin', active: true,
        pinHash, pinSalt: salt,
        notificationPrefs: { email: true, push: true, inApp: true, digest: false },
      };
    }
    set((s) => ({
      employees: [base, ...s.employees],
      accounts: newAccount ? [...s.accounts, newAccount] : s.accounts,
      auditLog: addAudit(s, 'create', 'Employee', `Added employee ${fullName(base)} (${id}) — ${base.designation}`, { entityId: id }),
    }));
    return { ok: true, id, pin: oneTimePin };
  },

  updateEmployee: (id, patch) => {
    set((s) => {
      const prev = s.employees.find((e) => e.id === id);
      if (!prev) return s;
      const after = s.employees.map((e) => (e.id === id ? { ...e, ...patch } : e));
      return {
        employees: after,
        auditLog: addAudit(s, 'update', 'Employee', `Updated employee record for ${fullName(prev)}`, { entityId: id, before: prev.designation, after: patch.designation || prev.designation }),
      };
    });
  },

  bulkAddEmployees: async (rows) => {
    let count = 0;
    for (const row of rows) {
      const res = await get().addEmployee(row);
      if (res.ok) count++;
    }
    return count;
  },

  requestProfileUpdate: (employeeId, nonSensitive, sensitive) => {
    const state = get();
    const actor = actorOf(state);
    const emp = state.employees.find((e) => e.id === employeeId);
    if (!emp) return;
    const now = new Date().toISOString();
    const hasSensitive = Object.values(sensitive).some((v) => v.trim() !== '');
    set((s) => ({
      employees: s.employees.map((e) => (e.id === employeeId ? { ...e, ...nonSensitive } : e)),
      profileRequests: hasSensitive
        ? [{ id: uid('PRQ'), employeeId, changes: sensitive, requestedAt: now, status: 'Pending' as const }, ...s.profileRequests]
        : s.profileRequests,
      auditLog: addAudit(s, 'update', 'EmployeeProfile', `${actor.actorName} updated own profile${hasSensitive ? ' and submitted bank details for HR verification' : ''}`, { entityId: employeeId, after: hasSensitive ? JSON.stringify(sensitive).replace(/"bankAccount":"[^"]*"/, '"bankAccount":"••••"') : undefined }),
    }));
  },

  reviewProfileRequest: (id, decision) => {
    const state = get();
    const actor = actorOf(state);
    if (!['super_admin', 'hr_admin'].includes(actor.actorRole)) return;
    const req = state.profileRequests.find((r) => r.id === id);
    if (!req || req.status !== 'Pending') return;
    set((s) => ({
      profileRequests: s.profileRequests.map((r) => (r.id === id ? { ...r, status: decision, reviewedBy: actor.actorName, reviewedAt: new Date().toISOString() } : r)),
      employees: decision === 'Approved' ? s.employees.map((e) => (e.id === req.employeeId ? { ...e, ...req.changes } : e)) : s.employees,
      auditLog: addAudit(s, decision === 'Approved' ? 'approve' : 'reject', 'ProfileChangeRequest', `${decision} profile change request for ${req.employeeId}`, { entityId: id }),
    }));
  },

  uploadDocument: (input) => {
    const state = get();
    const actor = actorOf(state);
    const now = new Date().toISOString();
    const existing = state.documents.find((d) => d.employeeId === input.employeeId && d.name.toLowerCase() === input.name.toLowerCase());
    set((s) => {
      let documents: DocumentFile[];
      if (existing) {
        documents = s.documents.map((d) =>
          d.id === existing.id
            ? {
                ...d,
                version: d.version + 1,
                fileName: input.fileName,
                sizeKb: input.sizeKb || 240,
                uploadedAt: now,
                uploadedBy: actor.actorName,
                expiryDate: input.expiryDate,
                signed: false,
                signedAt: undefined,
                signatureName: undefined,
                confidential: input.confidential ?? d.confidential,
                versions: [...d.versions, { version: d.version + 1, fileName: input.fileName, uploadedAt: now, uploadedBy: actor.actorName }],
              }
            : d
        );
      } else {
        documents = [
          {
            id: uid('DOC'), employeeId: input.employeeId, name: input.name, category: input.category, version: 1, fileName: input.fileName,
            sizeKb: input.sizeKb || 240, uploadedAt: now, uploadedBy: actor.actorName, expiryDate: input.expiryDate, signed: false,
            confidential: input.confidential ?? input.category === 'Medical', versions: [{ version: 1, fileName: input.fileName, uploadedAt: now, uploadedBy: actor.actorName }],
          },
          ...s.documents,
        ];
      }
      return {
        documents,
        auditLog: addAudit(s, existing ? 'update' : 'create', 'Document', `${existing ? `Uploaded version ${existing.version + 1} of` : 'Uploaded'} ${input.name} for ${input.employeeId}`, { entityId: existing?.id }),
      };
    });
  },

  signDocument: (id, signatureName) => {
    const now = new Date().toISOString();
    set((s) => ({
      documents: s.documents.map((d) => (d.id === id ? { ...d, signed: true, signedAt: now, signatureName } : d)),
      auditLog: addAudit(s, 'security', 'Document', `E-signature completed for document ${id}`, { entityId: id, after: `Signed by ${signatureName}` }),
    }));
  },

  deleteDocument: (id) => {
    set((s) => {
      const doc = s.documents.find((d) => d.id === id);
      return {
        documents: s.documents.filter((d) => d.id !== id),
        auditLog: doc ? addAudit(s, 'delete', 'Document', `Deleted document ${doc.name} (${doc.employeeId})`, { entityId: id }) : s.auditLog,
      };
    });
  },

  toggleOnboardingTask: (recordId, taskId) => {
    set((s) => {
      const records = s.onboardingRecords.map((rec) => {
        if (rec.id !== recordId) return rec;
        const tasks = rec.tasks.map((t) => (t.id === taskId ? { ...t, completed: !t.completed, completedAt: !t.completed ? new Date().toISOString() : undefined } : t));
        const allDone = tasks.length > 0 && tasks.every((t) => t.completed);
        const status: OnboardingRecord['status'] = allDone ? 'Completed' : rec.startDate > todayISO() ? 'Pre-boarding' : 'In Progress';
        return { ...rec, tasks, status };
      });
      const rec = records.find((r) => r.id === recordId);
      return {
        onboardingRecords: records,
        auditLog: addAudit(s, 'update', 'Onboarding', `Updated onboarding checklist for ${rec?.employeeId || recordId}`, { entityId: recordId }),
      };
    });
  },

  sendOnboardingReminder: (recordId) => {
    const state = get();
    const rec = state.onboardingRecords.find((r) => r.id === recordId);
    if (!rec) return;
    const pending = rec.tasks.filter((t) => !t.completed).length;
    const acc = accountForEmployee(state, rec.employeeId);
    const notes = makeNotifications(state, acc ? [acc.id] : [], { title: 'Onboarding reminder', message: `${pending} onboarding task${pending === 1 ? '' : 's'} still pending. Please complete them from My Workspace.`, type: 'warning', link: '/workspace' });
    set((s) => ({
      onboardingRecords: s.onboardingRecords.map((r) => (r.id === recordId ? { ...r, lastReminderAt: new Date().toISOString() } : r)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'update', 'Onboarding', `Sent onboarding reminder to ${rec.employeeId} (${pending} tasks pending)`, { entityId: recordId }),
    }));
  },

  sendWelcomeEmail: (recordId) => {
    const state = get();
    const rec = state.onboardingRecords.find((r) => r.id === recordId);
    if (!rec) return;
    const emp = state.employees.find((e) => e.id === rec.employeeId);
    const acc = accountForEmployee(state, rec.employeeId);
    const buddy = state.employees.find((e) => e.id === rec.buddyId);
    const notes = makeNotifications(state, acc ? [acc.id] : [], {
      title: 'Welcome to NovaOrbit!',
      message: `Hi ${emp?.firstName || 'there'}, your first day is ${rec.startDate}. Your buddy is ${buddy ? fullName(buddy) : 'your manager'}. Complete your pre-boarding tasks in My Workspace.`,
      type: 'success', link: '/workspace',
    });
    set((s) => ({
      onboardingRecords: s.onboardingRecords.map((r) => (r.id === recordId ? { ...r, welcomeSent: true } : r)),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'update', 'Onboarding', `Sent welcome email to ${rec.employeeId}`, { entityId: recordId }),
    }));
  },

  saveOnboardingTemplate: (template) => {
    set((s) => {
      const exists = s.onboardingTemplates.some((t) => t.id === template.id);
      const tpl = { ...template, id: template.id || uid('OT') };
      return {
        onboardingTemplates: exists ? s.onboardingTemplates.map((t) => (t.id === tpl.id ? tpl : t)) : [...s.onboardingTemplates, tpl],
        auditLog: addAudit(s, exists ? 'update' : 'create', 'OnboardingTemplate', `${exists ? 'Updated' : 'Created'} onboarding template "${tpl.name}"`, { entityId: tpl.id }),
      };
    });
  },

  uploadOnboardingDocument: (recordId, name) => {
    const actor = actorOf(get());
    set((s) => ({
      onboardingRecords: s.onboardingRecords.map((r) => (r.id === recordId ? { ...r, documentsUploaded: r.documentsUploaded.includes(name) ? r.documentsUploaded : [...r.documentsUploaded, name] } : r)),
      auditLog: addAudit(s, 'update', 'Onboarding', `New-hire portal: ${actor.actorName} uploaded ${name}`, { entityId: recordId }),
    }));
  },

  signOnboardingTask: (recordId, taskId, signatureName) => {
    const now = new Date().toISOString();
    set((s) => {
      const records = s.onboardingRecords.map((rec) => {
        if (rec.id !== recordId) return rec;
        const tasks = rec.tasks.map((t) => (t.id === taskId ? { ...t, completed: true, completedAt: now, signedBy: signatureName } : t));
        const status: OnboardingRecord['status'] = tasks.every((t) => t.completed) ? 'Completed' : 'In Progress';
        return { ...rec, tasks, status };
      });
      const rec = records.find((r) => r.id === recordId);
      return {
        onboardingRecords: records,
        auditLog: addAudit(s, 'security', 'Onboarding', `E-signature completed on onboarding document for ${rec?.employeeId || recordId}`, { entityId: recordId, after: `Signed by ${signatureName}` }),
      };
    });
  },

  startOffboarding: (input) => {
    const state = get();
    const actor = actorOf(state);
    if (!['super_admin', 'hr_admin'].includes(actor.actorRole)) return { ok: false, message: 'Only HR Admin or Super Admin can start offboarding.' };
    const emp = state.employees.find((e) => e.id === input.employeeId);
    if (!emp) return { ok: false, message: 'Employee not found.' };
    const existing = state.offboardingRecords.find((r) => r.employeeId === input.employeeId && r.status !== 'Completed');
    if (existing) return { ok: false, message: 'An active offboarding record already exists for this employee.' };
    if (input.lastWorkingDay < input.resignationDate) return { ok: false, message: 'Last working day cannot be before the resignation date.' };
    const id = `OFFB-${String(state.offboardingRecords.length + 1).padStart(3, '0')}`;
    const record: OffboardingRecord = {
      id, employeeId: input.employeeId, initiatedAt: new Date().toISOString(), resignationDate: input.resignationDate, lastWorkingDay: input.lastWorkingDay,
      reason: input.reason, status: 'In Progress', tasks: makeTaskSet(), accessDeactivated: false, lettersGenerated: false, alumni: false, rehireEligible: true,
      settlement: { leaveEncashment: 0, gratuity: 0, noticePay: 0, pendingSalary: 0, reimbursements: 0, deductions: 0, netPayable: 0, status: 'Pending' },
    };
    set((s) => ({
      offboardingRecords: [record, ...s.offboardingRecords],
      employees: s.employees.map((e) => (e.id === input.employeeId ? { ...e, status: 'Notice Period', noticeDate: input.resignationDate, exitDate: input.lastWorkingDay, exitReason: input.reason } : e)),
      auditLog: addAudit(s, 'create', 'Offboarding', `Started offboarding for ${fullName(emp)} — LWD ${input.lastWorkingDay}`, { entityId: id }),
    }));
    return { ok: true, id };
  },

  toggleOffboardingTask: (recordId, taskId) => {
    set((s) => ({
      offboardingRecords: s.offboardingRecords.map((r) => (r.id === recordId ? { ...r, tasks: r.tasks.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t)) } : r)),
      auditLog: addAudit(s, 'update', 'Offboarding', `Updated offboarding checklist ${recordId}`, { entityId: recordId }),
    }));
  },

  submitExitInterview: (recordId, data) => {
    set((s) => {
      const rec = s.offboardingRecords.find((r) => r.id === recordId);
      if (!rec) return s;
      return {
        offboardingRecords: s.offboardingRecords.map((r) =>
          r.id === recordId
            ? {
                ...r,
                exitInterview: { ...data, submittedAt: new Date().toISOString() },
                tasks: r.tasks.map((t) => (t.category === 'Exit Interview' ? { ...t, completed: true } : t)),
              }
            : r
        ),
        auditLog: addAudit(s, 'create', 'ExitInterview', `Exit interview recorded for ${rec.employeeId} — reason: ${data.reasonCategory}`, { entityId: recordId }),
      };
    });
  },

  deactivateAccess: (recordId) => {
    const state = get();
    const rec = state.offboardingRecords.find((r) => r.id === recordId);
    if (!rec) return;
    set((s) => ({
      offboardingRecords: s.offboardingRecords.map((r) =>
        r.id === recordId
          ? {
              ...r,
              accessDeactivated: true,
              tasks: r.tasks.map((t) => (t.category === 'Access' ? { ...t, completed: true } : t)),
            }
          : r
      ),
      accounts: s.accounts.map((a) => (a.employeeId === rec.employeeId ? { ...a, active: false } : a)),
      auditLog: addAudit(s, 'security', 'Access', `Access deactivated for ${rec.employeeId} — SSO, email and production access revoked`, { entityId: recordId }),
    }));
  },

  calculateSettlement: (recordId) => {
    const state = get();
    const rec = state.offboardingRecords.find((r) => r.id === recordId);
    if (!rec) return;
    const emp = state.employees.find((e) => e.id === rec.employeeId);
    if (!emp) return;
    const monthly = emp.ctcAnnual / 12;
    const basic = monthly * 0.4;
    const bal = state.leaveBalances.find((b) => b.employeeId === emp.id && b.leaveTypeId === 'LT-AL');
    const unused = bal ? Math.max(0, Math.min(15, bal.accrued + bal.carriedForward + bal.adjustment - bal.used)) : 0;
    const leaveEncashment = Math.round(unused * (monthly / 22));
    const tenure = tenureYears(emp.joinDate, rec.lastWorkingDay);
    const gratuity = tenure >= 5 ? Math.round((basic * 15 * tenure) / 26) : 0;
    const pendingSalary = Math.round(monthly);
    const reimbursements = state.expenseClaims.filter((c) => c.employeeId === emp.id && c.status === 'Approved' && !c.paidInRunId).reduce((a, c) => a + c.amount, 0);
    const noticePay = 0;
    const deductions = 0;
    const netPayable = leaveEncashment + gratuity + pendingSalary + reimbursements + noticePay - deductions;
    set((s) => ({
      offboardingRecords: s.offboardingRecords.map((r) =>
        r.id === recordId ? { ...r, settlement: { leaveEncashment, gratuity, noticePay, pendingSalary, reimbursements, deductions, netPayable, status: 'Calculated' } } : r
      ),
      auditLog: addAudit(s, 'update', 'FullAndFinalSettlement', `Calculated full & final settlement for ${emp.id}: Net payable ₹${netPayable.toLocaleString('en-IN')}`, { entityId: recordId }),
    }));
  },

  paySettlement: (recordId) => {
    const state = get();
    const rec = state.offboardingRecords.find((r) => r.id === recordId);
    if (!rec || rec.settlement.status === 'Pending') return;
    const empAcc = accountForEmployee(state, rec.employeeId);
    const notes = makeNotifications(state, empAcc ? [empAcc.id] : [], {
      title: 'Full & final settlement processed', message: `Your full and final settlement of ₹${rec.settlement.netPayable.toLocaleString('en-IN')} has been marked as paid.`, type: 'success', link: '/workspace',
    });
    set((s) => ({
      offboardingRecords: s.offboardingRecords.map((r) =>
        r.id === recordId
          ? { ...r, settlement: { ...r.settlement, status: 'Paid' }, tasks: r.tasks.map((t) => (t.title === 'Full and final settlement calculation' ? { ...t, completed: true } : t)) }
          : r
      ),
      notifications: [...notes, ...s.notifications],
      auditLog: addAudit(s, 'payroll', 'FullAndFinalSettlement', `Marked full & final settlement as paid for ${rec.employeeId}`, { entityId: recordId }),
    }));
  },

  generateOffboardingLetters: (recordId) => {
    const rec = get().offboardingRecords.find((r) => r.id === recordId);
    if (!rec) return;
    set((s) => ({
      offboardingRecords: s.offboardingRecords.map((r) => (r.id === recordId ? { ...r, lettersGenerated: true } : r)),
      auditLog: addAudit(s, 'update', 'Offboarding', `Generated experience and relieving letters for ${rec.employeeId}`, { entityId: recordId }),
    }));
  },

  completeOffboarding: (recordId) => {
    const state = get();
    const rec = state.offboardingRecords.find((r) => r.id === recordId);
    if (!rec) return;
    const emp = state.employees.find((e) => e.id === rec.employeeId);
    const hadAccess = state.accounts.some((a) => a.employeeId === rec.employeeId && a.active);
    set((s) => ({
      offboardingRecords: s.offboardingRecords.map((r) =>
        r.id === recordId
          ? { ...r, status: 'Completed', alumni: true, accessDeactivated: r.accessDeactivated || hadAccess, tasks: r.tasks.map((t) => (t.category === 'Access' ? { ...t, completed: true } : t)) }
          : r
      ),
      employees: s.employees.map((e) => (e.id === rec.employeeId ? { ...e, status: 'Terminated', exitDate: rec.lastWorkingDay, alumni: true, exitReason: rec.reason } : e)),
      accounts: s.accounts.map((a) => (a.employeeId === rec.employeeId ? { ...a, active: false } : a)),
      auditLog: addAudit(s, 'update', 'Offboarding', `Completed offboarding for ${emp ? fullName(emp) : rec.employeeId}; marked as alumnus${hadAccess ? ' and deactivated login access' : ''}`, { entityId: recordId }),
    }));
  },

  updateSettings: (patch) => {
    const state = get();
    const actor = actorOf(state);
    if (!['super_admin', 'hr_admin'].includes(actor.actorRole)) return;
    set((s) => ({
      settings: { ...s.settings, ...patch },
      auditLog: addAudit(s, 'update', 'Settings', `Updated company settings: ${Object.keys(patch).join(', ')}`, { before: JSON.stringify(Object.fromEntries(Object.keys(patch).map((k) => [k, (s.settings as unknown as Record<string, unknown>)[k]]))), after: JSON.stringify(patch) }),
    }));
  },

  addDepartment: (input) => {
    const id = `DEPT-${input.name.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 8)}`;
    set((s) => {
      if (s.departments.some((d) => d.id === id)) return s;
      return {
        departments: [...s.departments, { id, name: input.name, costCenter: input.costCenter, color: input.color }],
        auditLog: addAudit(s, 'create', 'Department', `Created department "${input.name}"`, { entityId: id }),
      };
    });
  },

  addLocation: (input) => {
    const id = uid('LOC');
    set((s) => ({
      locations: [...s.locations, { id, ...input, timezone: 'Asia/Kolkata' }],
      auditLog: addAudit(s, 'create', 'Location', `Added office location "${input.name}"`, { entityId: id }),
    }));
  },

  addCostCenter: (input) => {
    const id = `CC-${input.code.toUpperCase().replace(/[^A-Z0-9]/g, '')}`;
    set((s) => {
      if (s.costCenters.some((c) => c.id === id)) return s;
      return {
        costCenters: [...s.costCenters, { id, ...input }],
        auditLog: addAudit(s, 'create', 'CostCenter', `Created cost center ${input.code} — ${input.name}`, { entityId: id }),
      };
    });
  },

  addLegalEntity: (input) => {
    const id = uid('LE');
    set((s) => ({
      legalEntities: [...s.legalEntities, { id, ...input, locations: 0 }],
      auditLog: addAudit(s, 'create', 'LegalEntity', `Added legal entity "${input.name}" (${input.country})`, { entityId: id }),
    }));
  },

  saveWorkflow: (wf) => {
    set((s) => {
      const exists = s.workflows.some((w) => w.id === wf.id);
      const item = { ...wf, id: wf.id || uid('WF') };
      return {
        workflows: exists ? s.workflows.map((w) => (w.id === item.id ? item : w)) : [...s.workflows, item],
        auditLog: addAudit(s, 'workflow', 'Workflow', `${exists ? 'Updated' : 'Created'} workflow "${item.name}" (${item.steps.length} step${item.steps.length === 1 ? '' : 's'})`, { entityId: item.id }),
      };
    });
  },

  toggleWorkflow: (id) => {
    set((s) => {
      const wf = s.workflows.find((w) => w.id === id);
      if (!wf) return s;
      return {
        workflows: s.workflows.map((w) => (w.id === id ? { ...w, active: !w.active } : w)),
        auditLog: addAudit(s, 'workflow', 'Workflow', `${wf.active ? 'Paused' : 'Activated'} workflow "${wf.name}"`, { entityId: id }),
      };
    });
  },

  saveEmailTemplate: (tpl) => {
    set((s) => {
      const exists = s.emailTemplates.some((t) => t.id === tpl.id);
      const item = { ...tpl, id: tpl.id || uid('ET'), updatedAt: new Date().toISOString() };
      return {
        emailTemplates: exists ? s.emailTemplates.map((t) => (t.id === item.id ? item : t)) : [...s.emailTemplates, item],
        auditLog: addAudit(s, 'update', 'EmailTemplate', `${exists ? 'Updated' : 'Created'} email template "${item.name}"`, { entityId: item.id }),
      };
    });
  },

  toggleIntegration: (id) => {
    set((s) => {
      const item = s.integrations.find((i) => i.id === id);
      if (!item) return s;
      const connected = !item.connected;
      return {
        integrations: s.integrations.map((i) => (i.id === id ? { ...i, connected, lastSyncAt: connected ? new Date().toISOString() : i.lastSyncAt } : i)),
        auditLog: addAudit(s, 'security', 'Integration', `${connected ? 'Connected' : 'Disconnected'} integration "${item.name}"`, { entityId: id }),
      };
    });
  },

  saveApiWebhook: (wh) => {
    set((s) => {
      const exists = s.apiWebhooks.some((w) => w.id === wh.id);
      const item = { ...wh, id: wh.id || uid('WH') };
      return {
        apiWebhooks: exists ? s.apiWebhooks.map((w) => (w.id === item.id ? item : w)) : [...s.apiWebhooks, item],
        auditLog: addAudit(s, 'security', 'Webhook', `${exists ? 'Updated' : 'Created'} webhook "${item.label}"`, { entityId: item.id }),
      };
    });
  },

  toggleApiWebhook: (id) => {
    set((s) => ({
      apiWebhooks: s.apiWebhooks.map((w) => (w.id === id ? { ...w, active: !w.active } : w)),
      auditLog: addAudit(s, 'security', 'Webhook', `Toggled webhook ${id}`),
    }));
  },

  updateAccountRole: (accountId, role) => {
    const state = get();
    const actor = actorOf(state);
    if (actor.actorRole !== 'super_admin') return;
    set((s) => ({
      accounts: s.accounts.map((a) => (a.id === accountId ? { ...a, role, mfaEnabled: role === 'hr_admin' || role === 'super_admin' ? true : a.mfaEnabled } : a)),
      auditLog: addAudit(s, 'security', 'UserAccount', `Changed role for account ${accountId} to ${role}`, { entityId: accountId, before: state.accounts.find((a) => a.id === accountId)?.role, after: role }),
    }));
  },

  unlockAccount: (accountId) => {
    set((s) => ({
      accounts: s.accounts.map((a) => (a.id === accountId ? { ...a, failedAttempts: 0, lockedUntil: undefined, recoveryLocked: false, recoveryTicketId: undefined } : a)),
      auditLog: addAudit(s, 'security', 'UserAccount', `Unlocked account ${accountId} and cleared failed attempts`, { entityId: accountId }),
    }));
  },

  toggleAccountActive: (accountId) => {
    const state = get();
    if (state.session?.accountId === accountId) return;
    set((s) => ({
      accounts: s.accounts.map((a) => (a.id === accountId ? { ...a, active: !a.active } : a)),
      auditLog: addAudit(s, 'security', 'UserAccount', `${state.accounts.find((a) => a.id === accountId)?.active ? 'Deactivated' : 'Activated'} account ${accountId}`, { entityId: accountId }),
    }));
  },

  resetAccountPin: async (accountId) => {
    const state = get();
    const account = state.accounts.find((a) => a.id === accountId);
    if (!account) return { ok: false, message: 'Account not found.' };
    // Generate a one-time 4-digit PIN. The admin shares it with the user out of band;
    // the user is forced to change it at next sign-in is not enforced here, so the
    // audit log records that a reset happened.
    const pin = String(Math.floor(1000 + Math.random() * 9000));
    const salt = makeSalt();
    const pinHash = await hashPin(pin, salt);
    set((s) => ({
      accounts: s.accounts.map((a) => (a.id === accountId ? { ...a, pinHash, pinSalt: salt, failedAttempts: 0, lockedUntil: undefined, recoveryLocked: false, recoveryTicketId: undefined } : a)),
      auditLog: addAudit(s, 'security', 'UserAccount', `Reset PIN for account ${accountId} (one-time PIN issued)`, { entityId: accountId }),
    }));
    return { ok: true, pin };
  },
});
