import type {
  ApiWebhook,
  DocumentFile,
  EmailTemplate,
  Employee,
  Integration,
  OffboardingRecord,
  OnboardingRecord,
  OnboardingTask,
  OnboardingTemplate,
  WorkflowDef,
} from '../../types';
import { d, iso } from './ctx';

export function buildDocuments(employees: Employee[]): DocumentFile[] {
  const docs: DocumentFile[] = [];
  let n = 0;
  const add = (
    idx: number,
    name: string,
    category: DocumentFile['category'],
    extra: Partial<DocumentFile> = {}
  ) => {
    n++;
    const emp = employees[idx];
    const version = extra.version || 1;
    const fileName = `${name.replace(/[^A-Za-z0-9]+/g, '_')}_${emp.id}.pdf`;
    const priorVersions = Array.from({ length: version - 1 }, (_, k) => ({
      version: k + 1,
      fileName: `${name.replace(/[^A-Za-z0-9]+/g, '_')}_${emp.id}_v${k + 1}.pdf`,
      uploadedAt: iso(-180 + k * 20, 11, 0),
      uploadedBy: 'Priya Sharma',
    }));
    docs.push({
      id: `DOC-${String(n).padStart(3, '0')}`,
      employeeId: emp.id,
      name,
      category,
      version,
      fileName: version > 1 ? `${name.replace(/[^A-Za-z0-9]+/g, '_')}_${emp.id}_v${version}.pdf` : fileName,
      sizeKb: 120 + ((n * 37) % 780),
      uploadedAt: extra.uploadedAt || iso(-120 + (n % 60), 11, 15),
      uploadedBy: extra.uploadedBy || 'Priya Sharma',
      expiryDate: extra.expiryDate,
      signed: extra.signed ?? false,
      signedAt: extra.signedAt,
      signatureName: extra.signatureName,
      confidential: extra.confidential ?? false,
      versions: [...priorVersions, { version, fileName, uploadedAt: iso(-120 + (n % 60), 11, 15), uploadedBy: extra.uploadedBy || 'Priya Sharma' }],
    });
  };

  for (const emp of employees) {
    if (emp.status === 'Terminated') continue;
    const idx = Number(emp.id.slice(-4)) - 1;
    add(idx, 'Appointment Letter', 'Employment', { signed: true, signedAt: iso(-3, 10, 0), signatureName: `${emp.firstName} ${emp.lastName}`, uploadedAt: emp.joinDate <= d(0) ? iso(-30, 11, 0) : emp.joinDate });
    add(idx, 'PAN Card', 'Identity', { signed: true, signedAt: iso(-2, 10, 0), signatureName: `${emp.firstName} ${emp.lastName}` });
    if (idx < 20 || [24, 30, 32, 36, 38, 52].includes(idx)) add(idx, 'Aadhaar Card', 'Identity', { signed: true, signedAt: iso(-2, 10, 5), signatureName: `${emp.firstName} ${emp.lastName}` });
  }

  // Key documents for Sneha (the demo employee) and expiry alerts.
  add(5, 'Passport', 'Identity', { expiryDate: d(28), uploadedAt: iso(-40, 10, 0), uploadedBy: 'Sneha Nair' });
  add(5, 'Degree Certificate', 'Education', { uploadedAt: iso(-50, 10, 0), uploadedBy: 'Sneha Nair' });
  add(5, 'Medical Fitness Certificate', 'Medical', { confidential: true, uploadedAt: iso(-51, 10, 0), uploadedBy: 'Sneha Nair' });
  add(1, 'AWS Security Specialty Certificate', 'Education', { expiryDate: d(45), uploadedAt: iso(-300, 10, 0) });
  add(13, 'Passport', 'Identity', { expiryDate: d(22), uploadedAt: iso(-200, 10, 0) });
  add(20, 'Appointment Letter', 'Employment', { version: 2, signed: true, signedAt: iso(-70, 12, 0), signatureName: 'Anjali Verma', uploadedAt: iso(-70, 11, 0) });
  add(38, 'Passport', 'Identity', { expiryDate: d(-6), uploadedAt: iso(-500, 10, 0) });
  add(19, 'Form 16 — Previous Employer', 'Payroll', { confidential: true, uploadedAt: iso(-80, 10, 0) });
  add(29, 'Relieving Letter — Previous Employer', 'Employment', { signed: true, uploadedAt: iso(-100, 10, 0) });
  add(33, 'Employment Contract', 'Employment', { expiryDate: d(60), signed: true, signedAt: iso(-150, 10, 0), signatureName: 'Rakesh Nambiar', uploadedAt: iso(-150, 9, 30) });
  return docs;
}

function baseTasks(): OnboardingTask[] {
  const mk = (n: number, title: string, category: OnboardingTask['category'], ownerRole: OnboardingTask['ownerRole'], dueOffsetDays: number, requiresSignature = false, documentName?: string): OnboardingTask => ({
    id: `OT-T${n}`,
    title,
    category,
    ownerRole,
    dueOffsetDays,
    completed: false,
    requiresSignature,
    documentName,
  });
  return [
    mk(1, 'Sign employment contract and NDA', 'Documents', 'New Hire', 1, true, 'Employment Contract & NDA'),
    mk(2, 'Submit identity and education documents', 'Documents', 'New Hire', 1),
    mk(3, 'Share bank and tax details (PAN, UAN)', 'Documents', 'New Hire', 2),
    mk(4, 'Provision laptop and email account', 'IT Setup', 'IT', 0),
    mk(5, 'Grant role-based system access', 'IT Setup', 'IT', 1),
    mk(6, 'Acknowledge company policies', 'Policy', 'New Hire', 3, true, 'Employee Handbook & Code of Conduct'),
    mk(7, 'Complete POSH and Code of Conduct training', 'Training', 'New Hire', 5),
    mk(8, 'Meet your onboarding buddy', 'Buddy', 'Manager', 2),
    mk(9, 'Enroll in benefits', 'Other', 'HR', 7),
    mk(10, '30-day check-in with manager', 'Other', 'Manager', 30),
  ];
}

export const onboardingTemplates: OnboardingTemplate[] = [
  { id: 'OT-1', name: 'Default Full-time Onboarding', departmentId: 'all', locationId: 'all', employmentType: 'Full-time', description: 'Standard 30-day onboarding journey for all new full-time employees.', tasks: baseTasks(), active: true },
  {
    id: 'OT-2', name: 'Engineering Onboarding', departmentId: 'DEPT-ENG', locationId: 'all', employmentType: 'Full-time', description: 'Adds engineering tooling, architecture walkthrough and first-ship milestones.', active: true,
    tasks: [
      ...baseTasks(),
      { id: 'OT-T11', title: 'Set up GitHub, CI/CD and cloud sandbox access', category: 'IT Setup', ownerRole: 'IT', dueOffsetDays: 1, completed: false },
      { id: 'OT-T12', title: 'Architecture walkthrough and first good-first-issue', category: 'Training', ownerRole: 'Manager', dueOffsetDays: 5, completed: false },
    ],
  },
  {
    id: 'OT-3', name: 'Sales & Customer Success Onboarding', departmentId: 'DEPT-SALES', locationId: 'all', employmentType: 'Full-time', description: 'Adds CRM access, product pitch certification and shadow calls.', active: true,
    tasks: [
      ...baseTasks(),
      { id: 'OT-T11', title: 'Provision Salesforce CRM licence and territory', category: 'IT Setup', ownerRole: 'IT', dueOffsetDays: 1, completed: false },
      { id: 'OT-T12', title: 'Complete product pitch certification and shadow 3 calls', category: 'Training', ownerRole: 'Manager', dueOffsetDays: 10, completed: false },
    ],
  },
  { id: 'OT-4', name: 'Internship Onboarding', departmentId: 'all', locationId: 'all', employmentType: 'Intern', description: 'Lighter 14-day checklist for interns and trainees.', active: true, tasks: baseTasks().filter((t) => t.id !== 'OT-T9').slice(0, 8) },
];

function instantiate(templateId: string, completed: string[], signed: string[]): OnboardingTask[] {
  const template = onboardingTemplates.find((t) => t.id === templateId)!;
  return template.tasks.map((task, i) => {
    const isDone = completed.includes(task.title);
    const isSigned = signed.includes(task.title);
    return {
      ...task,
      id: `${templateId}-${task.id}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      completed: isDone,
      completedAt: isDone ? iso(-20 + (i % 8), 15, 0) : undefined,
      signedBy: isSigned ? 'Signed digitally' : undefined,
    };
  });
}

export function buildOnboardingRecords(employees: Employee[]): OnboardingRecord[] {
  return [
    {
      id: 'ONB-001', employeeId: employees[5].id, templateId: 'OT-2', startDate: d(-52), buddyId: employees[35].id, status: 'In Progress', welcomeSent: true, lastReminderAt: iso(-2, 9, 0), createdAt: iso(-55, 11, 0), documentsUploaded: ['Aadhaar Card', 'Degree Certificate', 'Medical Fitness Certificate'],
      tasks: instantiate('OT-2', ['Sign employment contract and NDA', 'Submit identity and education documents', 'Share bank and tax details (PAN, UAN)', 'Provision laptop and email account', 'Grant role-based system access', 'Complete POSH and Code of Conduct training', 'Meet your onboarding buddy', 'Enroll in benefits'], ['Sign employment contract and NDA']),
    },
    {
      id: 'ONB-002', employeeId: employees[30].id, templateId: 'OT-2', startDate: d(-24), buddyId: employees[22].id, status: 'In Progress', welcomeSent: true, createdAt: iso(-27, 12, 0), documentsUploaded: ['Aadhaar Card', 'Degree Certificate'],
      tasks: instantiate('OT-2', ['Sign employment contract and NDA', 'Submit identity and education documents', 'Provision laptop and email account', 'Grant role-based system access', 'Meet your onboarding buddy'], ['Sign employment contract and NDA', 'Acknowledge company policies']),
    },
    {
      id: 'ONB-003', employeeId: employees[36].id, templateId: 'OT-1', startDate: d(-38), buddyId: employees[35].id, status: 'In Progress', welcomeSent: true, lastReminderAt: iso(-4, 9, 0), createdAt: iso(-41, 10, 0), documentsUploaded: ['Aadhaar Card', 'Degree Certificate'],
      tasks: instantiate('OT-1', ['Sign employment contract and NDA', 'Submit identity and education documents', 'Share bank and tax details (PAN, UAN)', 'Provision laptop and email account', 'Grant role-based system access', 'Meet your onboarding buddy'], ['Sign employment contract and NDA', 'Acknowledge company policies']),
    },
  ];
}

export function buildOffboardingRecords(employees: Employee[]): OffboardingRecord[] {
  const mkTasks = (done: string[]): OffboardingRecord['tasks'] => {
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
    return items.map(([title, category, owner], i) => ({ id: `OB-T${i + 1}`, title, category, owner, completed: done.includes(title) }));
  };

  const kunal = employees.find((e) => e.firstName === 'Kunal')!;
  const vivek = employees.find((e) => e.firstName === 'Vivek')!;
  const ruchika = employees.find((e) => e.firstName === 'Ruchika')!;

  return [
    {
      id: 'OFFB-001', employeeId: kunal.id, initiatedAt: iso(-10, 10, 0), resignationDate: d(-10), lastWorkingDay: d(20), reason: 'Relocating to Singapore', status: 'In Progress',
      tasks: mkTasks(['Return laptop, charger and access cards', 'Knowledge transfer sessions and handover document', 'Clear expense advances and corporate card dues']),
      accessDeactivated: false, lettersGenerated: false, alumni: false, rehireEligible: true,
      settlement: { leaveEncashment: 177273, gratuity: 0, noticePay: 0, pendingSalary: 216667, reimbursements: 0, deductions: 0, netPayable: 393940, status: 'Pending' },
    },
    {
      id: 'OFFB-002', employeeId: vivek.id, initiatedAt: iso(-90, 10, 0), resignationDate: d(-90), lastWorkingDay: d(-45), reason: 'Performance', status: 'Completed',
      tasks: mkTasks(['Return laptop, charger and access cards', 'Revoke production and cloud access', 'Deactivate email, SSO and HRIS accounts on LWD', 'Knowledge transfer sessions and handover document', 'Close or reassign active projects and tickets', 'Complete exit interview', 'Full and final settlement calculation', 'Clear expense advances and corporate card dues']),
      exitInterview: { reasonCategory: 'Performance / role fit', rating: 2, wouldRecommend: false, managerRating: 2, comments: 'The role was not the right fit for my strengths. The team was supportive but expectations were unclear at times.', submittedAt: iso(-47, 15, 0) },
      accessDeactivated: true, lettersGenerated: true, alumni: true, rehireEligible: false,
      settlement: { leaveEncashment: 0, gratuity: 0, noticePay: 0, pendingSalary: 125000, reimbursements: 0, deductions: 0, netPayable: 125000, status: 'Paid' },
    },
    {
      id: 'OFFB-003', employeeId: ruchika.id, initiatedAt: iso(-240, 10, 0), resignationDate: d(-240), lastWorkingDay: d(-210), reason: 'Higher studies', status: 'Completed',
      tasks: mkTasks(['Return laptop, charger and access cards', 'Revoke production and cloud access', 'Deactivate email, SSO and HRIS accounts on LWD', 'Knowledge transfer sessions and handover document', 'Close or reassign active projects and tickets', 'Complete exit interview', 'Full and final settlement calculation', 'Clear expense advances and corporate card dues']),
      exitInterview: { reasonCategory: 'Higher studies', rating: 4, wouldRecommend: true, managerRating: 4, comments: 'Great learning culture and supportive manager. Leaving only to pursue a full-time master’s program.', submittedAt: iso(-208, 16, 0) },
      accessDeactivated: true, lettersGenerated: true, alumni: true, rehireEligible: true,
      settlement: { leaveEncashment: 86400, gratuity: 0, noticePay: 0, pendingSalary: 158333, reimbursements: 0, deductions: 0, netPayable: 244733, status: 'Paid' },
    },
  ];
}

export const workflows: WorkflowDef[] = [
  {
    id: 'WF-001', name: 'Leave Approval', trigger: 'Leave request submitted', description: 'Routes leave through the reporting manager, then HR for final approval. Auto-escalates when an approver does not act within SLA.', active: true, lastRunAt: iso(-1, 16, 20),
    steps: [
      { id: 'WFS-1', name: 'Manager review', approverRole: 'Reporting Manager', slaHours: 24, escalationRole: 'HR Admin' },
      { id: 'WFS-2', name: 'HR validation', approverRole: 'HR Admin', slaHours: 24, escalationRole: 'HR Lead' },
    ],
  },
  {
    id: 'WF-002', name: 'Expense Reimbursement', trigger: 'Expense claim submitted', description: 'Manager verifies business need, Finance validates policy and processes payment in the next payroll run.', active: true, lastRunAt: iso(-2, 11, 0),
    steps: [
      { id: 'WFS-3', name: 'Manager approval', approverRole: 'Reporting Manager', slaHours: 48, escalationRole: 'Finance' },
      { id: 'WFS-4', name: 'Finance policy check', approverRole: 'Finance', slaHours: 24, escalationRole: 'CFO' },
    ],
  },
  {
    id: 'WF-003', name: 'Job Requisition Approval', trigger: 'Requisition submitted', description: 'Ensures headcount and budget are approved before a role is opened to recruiters.', active: true, lastRunAt: iso(-3, 12, 0),
    steps: [
      { id: 'WFS-5', name: 'Hiring manager sign-off', approverRole: 'Hiring Manager', slaHours: 24, escalationRole: 'Executive' },
      { id: 'WFS-6', name: 'Finance budget check', approverRole: 'Finance', slaHours: 24, escalationRole: 'CFO' },
      { id: 'WFS-7', name: 'HR headcount check', approverRole: 'HR Admin', slaHours: 24, escalationRole: 'HR Lead' },
      { id: 'WFS-8', name: 'Executive approval', approverRole: 'Executive', slaHours: 48, escalationRole: 'CEO' },
    ],
  },
  {
    id: 'WF-004', name: 'Offer Approval', trigger: 'Offer created for candidate', description: 'HR validates the offer against the approved salary band; an Executive gives final sign-off.', active: true, lastRunAt: iso(-7, 16, 0),
    steps: [
      { id: 'WFS-9', name: 'HR Admin review', approverRole: 'HR Admin', slaHours: 24, escalationRole: 'HR Lead' },
      { id: 'WFS-10', name: 'Executive sign-off', approverRole: 'Executive', slaHours: 24, escalationRole: 'CEO' },
    ],
  },
  {
    id: 'WF-005', name: 'Payroll Approval', trigger: 'Payroll run submitted', description: 'Segregation of duties: the payroll preparer cannot approve. HR Admin reviews and approves; only then can payroll be locked.', active: true, lastRunAt: iso(-35, 15, 20),
    steps: [
      { id: 'WFS-11', name: 'HR Admin approval', approverRole: 'HR Admin', slaHours: 24, escalationRole: 'Executive' },
      { id: 'WFS-12', name: 'Payroll lock and bank file', approverRole: 'Payroll Officer', slaHours: 12, escalationRole: 'CFO' },
    ],
  },
  {
    id: 'WF-006', name: 'Exit Clearance', trigger: 'Resignation accepted', description: 'Coordinates asset return, access revocation, knowledge transfer and final settlement before the last working day.', active: true, lastRunAt: iso(-10, 10, 0),
    steps: [
      { id: 'WFS-13', name: 'Reporting manager clearance', approverRole: 'Reporting Manager', slaHours: 72, escalationRole: 'HR Admin' },
      { id: 'WFS-14', name: 'IT asset and access clearance', approverRole: 'IT Admin', slaHours: 48, escalationRole: 'HR Admin' },
      { id: 'WFS-15', name: 'Finance settlement approval', approverRole: 'Finance', slaHours: 72, escalationRole: 'CFO' },
    ],
  },
  {
    id: 'WF-007', name: 'Sensitive Profile Change', trigger: 'Employee edits bank or identity fields', description: 'Employee-initiated changes to bank details, legal name or tax identifiers require HR verification.', active: false,
    steps: [{ id: 'WFS-16', name: 'HR verification', approverRole: 'HR Admin', slaHours: 24, escalationRole: 'HR Lead' }],
  },
];

export const emailTemplates: EmailTemplate[] = [
  { id: 'ET-01', name: 'Application received', category: 'Recruitment', subject: 'We received your application — {{job_title}}', body: 'Hi {{candidate_name}},\n\nThank you for applying for the {{job_title}} role at {{company_name}}. Our team is reviewing your profile and will get back to you within 5 working days.\n\nWarm regards,\n{{recruiter_name}}\nTalent Acquisition, {{company_name}}', variables: ['candidate_name', 'job_title', 'company_name', 'recruiter_name'], updatedAt: iso(-30, 10) },
  { id: 'ET-02', name: 'Interview invitation', category: 'Recruitment', subject: 'Interview invitation — {{job_title}} at {{company_name}}', body: 'Hi {{candidate_name}},\n\nWe are excited to invite you to a {{interview_round}} for the {{job_title}} role. The interview is scheduled for {{interview_date}} with {{panel_names}}.\n\nJoin link: {{meeting_link}}\n\nPlease reply if you need any adjustments.\n\nBest,\n{{recruiter_name}}', variables: ['candidate_name', 'job_title', 'interview_round', 'interview_date', 'panel_names', 'meeting_link', 'recruiter_name'], updatedAt: iso(-25, 11) },
  { id: 'ET-03', name: 'Offer letter', category: 'Recruitment', subject: 'Your offer from {{company_name}} — {{job_title}}', body: 'Hi {{candidate_name}},\n\nCongratulations! We are delighted to offer you the position of {{job_title}} at {{company_name}}. Your annual CTC will be {{ctc}} and your proposed joining date is {{joining_date}}.\n\nThe formal offer letter is attached. This offer is valid until {{expiry_date}}.\n\nWelcome to the team!\n{{sender_name}}', variables: ['candidate_name', 'job_title', 'company_name', 'ctc', 'joining_date', 'expiry_date', 'sender_name'], updatedAt: iso(-20, 12) },
  { id: 'ET-04', name: 'Welcome to NovaOrbit', category: 'Onboarding', subject: 'Welcome to {{company_name}}, {{employee_name}}!', body: 'Hi {{employee_name}},\n\nWelcome aboard! Your first day is {{joining_date}} and your buddy will be {{buddy_name}}. Please complete the pre-boarding tasks in your portal before day one.\n\nWe cannot wait to build with you.\nPeople & Culture, {{company_name}}', variables: ['company_name', 'employee_name', 'joining_date', 'buddy_name'], updatedAt: iso(-18, 9) },
  { id: 'ET-05', name: 'Payslip notification', category: 'Payroll', subject: 'Your payslip for {{pay_period}} is ready', body: 'Hi {{employee_name}},\n\nYour payslip for {{pay_period}} has been published. Net pay: {{net_pay}}. It will be credited to your registered bank account by {{pay_date}}.\n\nYou can download the payslip from My Workspace → Pay & Documents.\n\nRegards,\nPayroll Team', variables: ['employee_name', 'pay_period', 'net_pay', 'pay_date'], updatedAt: iso(-12, 14) },
  { id: 'ET-06', name: 'Exit confirmation', category: 'Offboarding', subject: 'Exit confirmation and final settlement — {{employee_name}}', body: 'Hi {{employee_name}},\n\nWe have received and accepted your resignation. Your last working day is {{last_working_day}}. Please complete the clearance tasks in your offboarding checklist.\n\nYour full and final settlement will be processed within 30 days of your last working day.\n\nWarm regards,\nPeople & Culture', variables: ['employee_name', 'last_working_day'], updatedAt: iso(-40, 10) },
];

export const integrations: Integration[] = [
  { id: 'INT-QBO', name: 'QuickBooks', category: 'Accounting', description: 'Sync payroll journals and expense entries to QuickBooks Online.', connected: false, mode: 'OAuth' },
  { id: 'INT-XERO', name: 'Xero', category: 'Accounting', description: 'Post payroll journals to Xero and reconcile bank payments.', connected: false, mode: 'OAuth' },
  { id: 'INT-TALLY', name: 'Tally Prime', category: 'Accounting', description: 'Export payroll and reimbursement journals in Tally XML format.', connected: false, mode: 'API Key' },
  { id: 'INT-SAP', name: 'SAP SuccessFactors', category: 'Accounting', description: 'Two-way employee master data sync for enterprise tenants.', connected: false, mode: 'SAML' },
  { id: 'INT-ZOHO', name: 'Zoho Payroll', category: 'Payroll', description: 'Send approved payroll inputs and bank advice to Zoho Payroll for statutory filing.', connected: true, lastSyncAt: iso(-33, 17, 5), mode: 'OAuth' },
  { id: 'INT-ADP', name: 'ADP Workforce Now', category: 'Payroll', description: 'Outsource multi-state US payroll with automatic input exchange.', connected: false, mode: 'API Key' },
  { id: 'INT-GUSTO', name: 'Gusto', category: 'Payroll', description: 'US payroll and benefits partner integration.', connected: false, mode: 'OAuth' },
  { id: 'INT-GCAL', name: 'Google Calendar', category: 'Calendar', description: 'Two-way sync for interviews, holidays, leave and review deadlines.', connected: true, lastSyncAt: iso(0, 9, 10), mode: 'OAuth', featured: true },
  { id: 'INT-OUTLOOK', name: 'Outlook Calendar', category: 'Calendar', description: 'Sync interviews and company holidays with Microsoft 365 calendars.', connected: false, mode: 'OAuth' },
  { id: 'INT-SLACK', name: 'Slack', category: 'Communication', description: 'Send approvals, announcements and birthday wishes to Slack channels.', connected: true, lastSyncAt: iso(0, 9, 22), mode: 'OAuth', featured: true },
  { id: 'INT-TEAMS', name: 'Microsoft Teams', category: 'Communication', description: 'Notifications, approval cards and interview links in Teams.', connected: false, mode: 'OAuth' },
  { id: 'INT-SMTP', name: 'SMTP Email', category: 'Communication', description: 'Transactional email delivery for OTPs, offers and payslips.', connected: true, lastSyncAt: iso(0, 8, 45), mode: 'API Key', featured: true },
  { id: 'INT-OKTA', name: 'Okta', category: 'Identity', description: 'SSO (SAML 2.0 / OIDC) and SCIM user provisioning.', connected: false, mode: 'SAML' },
  { id: 'INT-AZURE', name: 'Microsoft Entra ID', category: 'Identity', description: 'Enterprise SSO and automatic account deactivation on exit.', connected: false, mode: 'SAML' },
  { id: 'INT-GWS', name: 'Google Workspace', category: 'Identity', description: 'Google SSO, directory sync and automatic account suspension after exit.', connected: true, lastSyncAt: iso(0, 8, 30), mode: 'OAuth', featured: true },
  { id: 'INT-LI', name: 'LinkedIn Jobs', category: 'Job Boards', description: 'Publish approved requisitions to LinkedIn and import applicants.', connected: true, lastSyncAt: iso(-1, 15, 0), mode: 'OAuth' },
  { id: 'INT-NAUKRI', name: 'Naukri', category: 'Job Boards', description: 'Post jobs and pull candidate profiles from Naukri Resdex.', connected: true, lastSyncAt: iso(-1, 14, 20), mode: 'API Key' },
  { id: 'INT-INDEED', name: 'Indeed', category: 'Job Boards', description: 'Sponsored and organic job distribution through the Indeed XML feed.', connected: false, mode: 'API Key' },
  { id: 'INT-ZKT', name: 'ZKTeco BioTime', category: 'Biometric', description: 'Pull biometric punch logs from ZKTeco devices every 5 minutes.', connected: true, lastSyncAt: iso(0, 9, 38), mode: 'API Key' },
  { id: 'INT-SUPREMA', name: 'Suprema BioStar', category: 'Biometric', description: 'Sync Suprema access-control and attendance devices.', connected: false, mode: 'API Key' },
  { id: 'INT-DOCU', name: 'DocuSign', category: 'E-signature', description: 'Send offer letters, contracts and policy acknowledgements for e-signature.', connected: true, lastSyncAt: iso(-2, 16, 0), mode: 'OAuth' },
  { id: 'INT-ADOBE', name: 'Adobe Acrobat Sign', category: 'E-signature', description: 'Alternative e-signature provider for global entities.', connected: false, mode: 'OAuth' },
];

export const apiWebhooks: ApiWebhook[] = [
  { id: 'WH-001', label: 'HRIS → Data warehouse', url: 'https://api.novaorbit-data.internal/hooks/people', events: ['employee.created', 'employee.updated', 'employee.terminated'], active: true, lastDeliveryAt: iso(-1, 22, 0), secretPreview: 'whsec_••••••••4f2a' },
  { id: 'WH-002', label: 'Payroll → Finance ERP', url: 'https://erp.novaorbit.internal/webhooks/payroll', events: ['payroll.locked', 'payslip.published'], active: true, lastDeliveryAt: iso(-33, 17, 10), secretPreview: 'whsec_••••••••9c1d' },
  { id: 'WH-003', label: 'Slack — People announcements', url: 'https://hooks.slack.com/services/T000/B000/••••', events: ['announcement.published', 'birthday.today'], active: true, lastDeliveryAt: iso(0, 9, 0), secretPreview: 'whsec_••••••••aa71' },
];
