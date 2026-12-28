export type Role =
  | 'super_admin'
  | 'hr_admin'
  | 'manager'
  | 'employee'
  | 'payroll_officer'
  | 'recruiter'
  | 'auditor'
  | 'executive';

export type EmployeeStatus =
  | 'Active'
  | 'On Leave'
  | 'Probation'
  | 'Notice Period'
  | 'Terminated'
  | 'Rehired';

export interface Department {
  id: string;
  name: string;
  headId?: string;
  costCenter: string;
  color: string;
}

export interface Location {
  id: string;
  name: string;
  city: string;
  country: string;
  address: string;
  timezone: string;
}

export interface LegalEntity {
  id: string;
  name: string;
  country: string;
  taxId: string;
  locations: number;
}

export interface CostCenter {
  id: string;
  code: string;
  name: string;
  ownerId?: string;
  budget: number;
}

export interface EducationItem {
  degree: string;
  institution: string;
  year: string;
}

export interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  personalEmail: string;
  phone: string;
  gender: 'Male' | 'Female' | 'Other';
  dob: string;
  bloodGroup: string;
  maritalStatus: string;
  nationality: string;
  status: EmployeeStatus;
  departmentId: string;
  designation: string;
  grade: string;
  locationId: string;
  legalEntityId: string;
  costCenterId: string;
  managerId: string | null;
  employmentType: 'Full-time' | 'Part-time' | 'Contract' | 'Intern';
  workMode: 'Office' | 'Hybrid' | 'Remote';
  shiftId: string;
  joinDate: string;
  confirmationDate?: string;
  exitDate?: string;
  exitReason?: string;
  noticeDate?: string;
  alumni?: boolean;
  rehireEligible?: boolean;
  ctcAnnual: number;
  address: string;
  city: string;
  state: string;
  pincode: string;
  emergencyName: string;
  emergencyRelation: string;
  emergencyPhone: string;
  bankName: string;
  bankAccount: string;
  bankIfsc: string;
  pan: string;
  uan: string;
  education: EducationItem[];
  certifications: string[];
  skills: string[];
  customFields: Record<string, string>;
  avatarHue: number;
  isManager?: boolean;
}

export interface UserAccount {
  id: string;
  employeeId: string;
  role: Role;
  loginId: string;
  firebaseUid?: string;
  pinHash?: string;
  pinSalt?: string;
  failedAttempts: number;
  lockedUntil?: number;
  mfaEnabled: boolean;
  active: boolean;
  lastLoginAt?: string;
  recoveryLocked?: boolean;
  recoveryTicketId?: string;
  notificationPrefs: {
    email: boolean;
    push: boolean;
    inApp: boolean;
    digest: boolean;
  };
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action:
    | 'login'
    | 'login_failed'
    | 'logout'
    | 'create'
    | 'update'
    | 'delete'
    | 'approve'
    | 'reject'
    | 'export'
    | 'security'
    | 'workflow'
    | 'payroll';
  entity: string;
  entityId?: string;
  description: string;
  ip: string;
  before?: string;
  after?: string;
}

export interface DocumentFile {
  id: string;
  employeeId: string;
  name: string;
  category: 'Identity' | 'Employment' | 'Education' | 'Payroll' | 'Medical' | 'Policy' | 'Other';
  version: number;
  fileName: string;
  sizeKb: number;
  uploadedAt: string;
  uploadedBy: string;
  expiryDate?: string;
  signed: boolean;
  signedAt?: string;
  signatureName?: string;
  confidential: boolean;
  versions: { version: number; fileName: string; uploadedAt: string; uploadedBy: string }[];
}

export interface OnboardingTask {
  id: string;
  title: string;
  category: 'IT Setup' | 'Documents' | 'Policy' | 'Training' | 'Buddy' | 'Other';
  ownerRole: 'HR' | 'IT' | 'Manager' | 'New Hire' | 'Finance';
  dueOffsetDays: number;
  completed: boolean;
  completedAt?: string;
  requiresSignature?: boolean;
  signedBy?: string;
  documentName?: string;
}

export interface OnboardingTemplate {
  id: string;
  name: string;
  departmentId: string | 'all';
  locationId: string | 'all';
  employmentType: 'Full-time' | 'Part-time' | 'Contract' | 'Intern' | 'all';
  description: string;
  tasks: OnboardingTask[];
  active: boolean;
}

export interface OnboardingRecord {
  id: string;
  employeeId: string;
  templateId: string;
  startDate: string;
  buddyId: string | null;
  status: 'Pre-boarding' | 'In Progress' | 'Completed';
  tasks: OnboardingTask[];
  welcomeSent: boolean;
  lastReminderAt?: string;
  documentsUploaded: string[];
  createdAt: string;
}

export interface OffboardingTask {
  id: string;
  title: string;
  category: 'Assets' | 'Access' | 'Knowledge Transfer' | 'Exit Interview' | 'Settlement' | 'Other';
  owner: string;
  completed: boolean;
}

export interface OffboardingRecord {
  id: string;
  employeeId: string;
  initiatedAt: string;
  resignationDate: string;
  lastWorkingDay: string;
  reason: string;
  status: 'Initiated' | 'In Progress' | 'Completed';
  tasks: OffboardingTask[];
  exitInterview?: {
    reasonCategory: string;
    rating: number;
    wouldRecommend: boolean;
    managerRating: number;
    comments: string;
    submittedAt: string;
  };
  accessDeactivated: boolean;
  settlement: {
    leaveEncashment: number;
    gratuity: number;
    noticePay: number;
    pendingSalary: number;
    reimbursements: number;
    deductions: number;
    netPayable: number;
    status: 'Pending' | 'Calculated' | 'Paid';
  };
  lettersGenerated: boolean;
  alumni: boolean;
  rehireEligible: boolean;
}

export interface Shift {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  weeklyOff: string[];
  color: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string;
  punchIn: string | null;
  punchOut: string | null;
  source: 'Web' | 'Mobile' | 'Biometric';
  status: 'Present' | 'Remote' | 'Absent' | 'On Leave' | 'Half Day' | 'Holiday' | 'Regularized';
  workHours: number;
  overtimeMins: number;
  flags: ('Late' | 'Early Exit' | 'Overtime' | 'Missing Punch')[];
  note?: string;
}

export interface RegularizationRequest {
  id: string;
  employeeId: string;
  date: string;
  requestedIn: string;
  requestedOut: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  managerId: string;
  reviewedBy?: string;
  createdAt: string;
}

export interface RosterEntry {
  id: string;
  employeeId: string;
  weekStart: string;
  shiftId: string;
  days: ('Morning' | 'General' | 'Evening' | 'Night' | 'Off')[];
}

export interface ShiftSwapRequest {
  id: string;
  requesterId: string;
  partnerId: string;
  date: string;
  fromShiftId: string;
  toShiftId: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  createdAt: string;
}

export interface TimesheetEntry {
  id: string;
  employeeId: string;
  weekStart: string;
  project: string;
  task: string;
  mon: number;
  tue: number;
  wed: number;
  thu: number;
  fri: number;
  status: 'Draft' | 'Submitted' | 'Approved' | 'Rejected';
  managerId: string | null;
  note?: string;
}

export interface Holiday {
  id: string;
  name: string;
  date: string;
  type: 'National' | 'Regional' | 'Optional' | 'Company';
  locations: string[] | 'all';
  year: number;
}

export interface LeaveType {
  id: string;
  name: string;
  annualQuota: number;
  color: string;
  paid: boolean;
  accrualPerMonth: number;
  carryForwardMax: number;
  encashable: boolean;
  allowHalfDay: boolean;
  allowHourly: boolean;
  requiresDocument?: boolean;
  description: string;
}

export interface LeaveBalance {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  year: number;
  accrued: number;
  used: number;
  carriedForward: number;
  adjustment: number;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  startHalf?: 'First Half' | 'Second Half';
  endHalf?: 'First Half' | 'Second Half';
  hours?: number;
  durationDays: number;
  reason: string;
  status: 'Pending Manager' | 'Pending HR' | 'Approved' | 'Rejected' | 'Cancelled';
  appliedAt: string;
  managerId: string | null;
  managerAction?: { by: string; at: string; note?: string };
  hrAction?: { by: string; at: string; note?: string };
  escalated?: boolean;
  contactDuringLeave?: string;
  modifiedFrom?: string;
}

export interface LeaveLedgerEntry {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  date: string;
  description: string;
  delta: number;
  balanceAfter: number;
}

export interface SalaryStructure {
  employeeId: string;
  effectiveDate: string;
  basic: number;
  hra: number;
  specialAllowance: number;
  conveyance: number;
  otherAllowance: number;
  pfEmployee: number;
  pfEmployer: number;
  professionalTax: number;
  tds: number;
  insurance: number;
}

export interface SalaryRevision {
  id: string;
  employeeId: string;
  effectiveDate: string;
  previousCtc: number;
  newCtc: number;
  reason: string;
  approvedBy: string;
  createdAt: string;
}

export interface PayslipLine {
  label: string;
  amount: number;
  type: 'earning' | 'deduction';
}

export interface Payslip {
  employeeId: string;
  daysPayable: number;
  lopDays: number;
  overtimePay: number;
  reimbursement: number;
  grossEarnings: number;
  totalDeductions: number;
  netPay: number;
  lines: PayslipLine[];
}

export interface PayrollRun {
  id: string;
  month: string;
  periodLabel: string;
  payDate: string;
  cutoffDate: string;
  status: 'Draft' | 'Pending Approval' | 'Approved' | 'Locked';
  createdAt: string;
  createdBy: string;
  submittedBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  lockedAt?: string;
  reimbursementClaimIds?: string[];
  employeeCount: number;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  totalEmployerCost: number;
  payslips: Payslip[];
  notes?: string;
}

export type ExpenseCategory =
  | 'Travel'
  | 'Meals'
  | 'Hotel'
  | 'Internet'
  | 'Equipment'
  | 'Mileage'
  | 'Per Diem'
  | 'Other';

export interface ExpenseClaim {
  id: string;
  employeeId: string;
  category: ExpenseCategory;
  title: string;
  date: string;
  amount: number;
  currency: 'INR' | 'USD';
  receiptName?: string;
  status: 'Draft' | 'Pending Manager' | 'Pending Finance' | 'Approved' | 'Rejected' | 'Paid';
  managerId: string | null;
  managerAction?: { by: string; at: string };
  financeAction?: { by: string; at: string; note?: string };
  policyLimit: number;
  policyException: boolean;
  notes: string;
  submittedAt?: string;
  paidInRunId?: string;
  ocrScanned?: boolean;
  merchant?: string;
}

export interface CorpCardTransaction {
  id: string;
  cardHolderId: string;
  merchant: string;
  date: string;
  amount: number;
  status: 'Unmatched' | 'Matched' | 'Reconciled';
  matchedClaimId?: string;
}

export interface BenefitPlan {
  id: string;
  name: string;
  category: 'Health' | 'Life' | 'Dental' | 'Vision' | 'Retirement' | 'Wellness';
  provider: string;
  description: string;
  employeeCostMonthly: number;
  employerCostMonthly: number;
  coverage: string;
  eligibility: string;
  enrollmentOpen: boolean;
}

export interface Dependent {
  id: string;
  name: string;
  relation: 'Spouse' | 'Child' | 'Parent' | 'Other';
  dob: string;
  documentName?: string;
  verified: boolean;
}

export interface BenefitEnrollment {
  id: string;
  employeeId: string;
  planId: string;
  status: 'Enrolled' | 'Pending' | 'Waived' | 'Terminated';
  enrolledAt: string;
  dependents: Dependent[];
  lifeEvent?: string;
}

export interface GoalCheckIn {
  date: string;
  progress: number;
  note: string;
  by: string;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  type: 'OKR' | 'KPI';
  ownerId: string;
  parentGoalId: string | null;
  cycle: string;
  progress: number;
  target: string;
  unit: string;
  status: 'On Track' | 'At Risk' | 'Off Track' | 'Completed';
  dueDate: string;
  weight: number;
  checkIns: GoalCheckIn[];
}

export interface Competency {
  id: string;
  name: string;
  description: string;
  category: 'Core' | 'Leadership' | 'Functional';
}

export interface ReviewCycle {
  id: string;
  name: string;
  type: 'Annual' | 'Half-Yearly' | 'Quarterly' | 'Probation';
  startDate: string;
  endDate: string;
  dueDate: string;
  status: 'Draft' | 'Active' | 'Calibration' | 'Completed';
  includeSelf: boolean;
  includePeer: boolean;
  includeManager: boolean;
  include360: boolean;
}

export interface Review {
  id: string;
  cycleId: string;
  employeeId: string;
  reviewerId: string;
  type: 'Self' | 'Manager' | 'Peer' | '360';
  status: 'Pending' | 'In Progress' | 'Submitted' | 'Acknowledged';
  ratings: Record<string, number>;
  overall: number;
  strengths: string;
  improvements: string;
  submittedAt?: string;
  calibratedRating?: number;
}

export interface Feedback {
  id: string;
  fromId: string;
  toId: string;
  type: 'Praise' | 'Recognition' | 'Constructive';
  message: string;
  visibility: 'Public' | 'Manager Only';
  date: string;
  likes: string[];
}

export interface OneOnOne {
  id: string;
  managerId: string;
  employeeId: string;
  date: string;
  agenda: string;
  notes: string;
  actionItems: { id: string; text: string; done: boolean; dueDate?: string }[];
  status: 'Scheduled' | 'Completed';
}

export interface PIP {
  id: string;
  employeeId: string;
  managerId: string;
  startDate: string;
  endDate: string;
  concerns: string;
  expectations: string;
  status: 'Active' | 'Extended' | 'Closed - Met' | 'Closed - Not Met';
  checkIns: { date: string; note: string; by: string }[];
}

export interface SurveyQuestion {
  id: string;
  text: string;
  type: 'Rating' | 'eNPS' | 'Text';
}

export interface Survey {
  id: string;
  title: string;
  description: string;
  type: 'Pulse' | 'eNPS' | 'Engagement';
  anonymous: boolean;
  status: 'Draft' | 'Active' | 'Closed';
  startDate: string;
  endDate: string;
  questions: SurveyQuestion[];
  responses: { id: string; answers: Record<string, string | number>; submittedAt: string }[];
  audienceDept: string | 'all';
}

export interface Course {
  id: string;
  title: string;
  provider: 'Internal' | 'External';
  providerName: string;
  category: string;
  format: 'Video' | 'Workshop' | 'E-learning' | 'Classroom';
  durationMins: number;
  mandatory: boolean;
  targetRoles: Role[] | 'all';
  departments: string[] | 'all';
  description: string;
  skills: string[];
  hasCertificate: boolean;
  certificateValidityMonths?: number;
  externalUrl?: string;
}

export interface Enrollment {
  id: string;
  courseId: string;
  employeeId: string;
  status: 'Assigned' | 'In Progress' | 'Completed' | 'Overdue';
  progress: number;
  dueDate: string;
  completedAt?: string;
  score?: number;
  certificateId?: string;
}

export interface SuccessionPlan {
  id: string;
  roleTitle: string;
  incumbentId: string;
  readyNowIds: string[];
  readyLaterIds: string[];
  notes: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: 'Company' | 'HR' | 'Event' | 'Celebration' | 'Alert';
  audienceDept: string | 'all';
  audienceLocation: string | 'all';
  authorId: string;
  publishedAt: string;
  pinned: boolean;
  readBy: string[];
  reactions: { emoji: string; userIds: string[] }[];
}

export interface PolicyDoc {
  id: string;
  title: string;
  category: 'HR' | 'Finance' | 'IT Security' | 'Compliance' | 'Workplace';
  version: string;
  effectiveDate: string;
  content: string;
  requiresAck: boolean;
  ackedBy: string[];
  fileName: string;
  ownerId: string;
  updatedAt: string;
}

export interface TicketReply {
  id: string;
  authorId: string;
  message: string;
  at: string;
  internal: boolean;
}

export interface HelpdeskTicket {
  id: string;
  subject: string;
  category: 'Payroll' | 'Leave' | 'IT Access' | 'Benefits' | 'Documents' | 'Policy' | 'Other';
  description: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: 'Open' | 'In Progress' | 'Resolved' | 'Closed';
  createdAt: string;
  slaDueAt: string;
  assignedTo: string | null;
  requesterId: string;
  replies: TicketReply[];
  rating?: number;
}

export interface KBArticle {
  id: string;
  title: string;
  category: string;
  content: string;
  views: number;
  helpful: number;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'info' | 'approval' | 'warning' | 'success';
  read: boolean;
  createdAt: string;
  link?: string;
}

export interface ComplianceItem {
  id: string;
  title: string;
  category: 'Statutory' | 'License' | 'Contract' | 'Policy';
  dueDate: string;
  ownerId: string;
  status: 'Upcoming' | 'Due Soon' | 'Overdue' | 'Completed';
  notes: string;
  recurrence: 'Monthly' | 'Quarterly' | 'Annual' | 'One-time';
}

export interface GrievanceCase {
  id: string;
  type: 'POSH' | 'Whistleblower' | 'Grievance';
  title: string;
  description: string;
  anonymous: boolean;
  reporterId: string | null;
  assignedTo: string;
  severity: 'Low' | 'Medium' | 'High' | 'Critical';
  status: 'Open' | 'Investigating' | 'Resolved' | 'Closed';
  createdAt: string;
  updatedAt: string;
  resolution?: string;
  timeline: { date: string; note: string; by: string }[];
}

export interface ConsentRecord {
  employeeId: string;
  essential: boolean;
  payroll: boolean;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
  erasureRequested?: 'None' | 'Pending' | 'Completed';
  correctionRequested?: boolean;
}

export interface Requisition {
  id: string;
  title: string;
  departmentId: string;
  locationId: string;
  employmentType: 'Full-time' | 'Part-time' | 'Contract' | 'Intern';
  openings: number;
  budgetAnnual: number;
  hiringManagerId: string;
  recruiterId: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: 'Draft' | 'Pending Approval' | 'Approved' | 'Open' | 'On Hold' | 'Closed';
  createdOn: string;
  targetDate: string;
  description: string;
  requirements: string[];
  approvalChain: { role: string; approverId: string; status: 'Pending' | 'Approved' | 'Rejected' }[];
  published: { careerPage: boolean; linkedin: boolean; naukri: boolean; indeed: boolean };
}

export interface CandidateNote {
  date: string;
  by: string;
  text: string;
}

export interface Candidate {
  id: string;
  name: string;
  email: string;
  phone: string;
  requisitionId: string;
  source: 'LinkedIn' | 'Naukri' | 'Indeed' | 'Referral' | 'Career Page' | 'Agency';
  stage: string;
  appliedOn: string;
  resumeName: string;
  rating: number;
  skills: string[];
  currentCompany: string;
  experienceYears: number;
  expectedCtc: number;
  noticePeriodDays: number;
  currentLocation: string;
  notes: CandidateNote[];
  rejectedReason?: string;
  parsed?: boolean;
}

export interface Interview {
  id: string;
  candidateId: string;
  requisitionId: string;
  round: string;
  dateTime: string;
  durationMins: number;
  mode: 'Video' | 'Onsite' | 'Phone';
  meetingLink?: string;
  panelIds: string[];
  status: 'Scheduled' | 'Completed' | 'Cancelled' | 'No Show';
  calendarSynced: boolean;
}

export interface Scorecard {
  id: string;
  candidateId: string;
  interviewId: string | null;
  interviewerId: string;
  competencies: Record<string, number>;
  strengths: string;
  concerns: string;
  recommendation: 'Strong Yes' | 'Yes' | 'No' | 'Strong No';
  submittedAt: string;
}

export interface Offer {
  id: string;
  candidateId: string;
  requisitionId: string;
  designation: string;
  ctcAnnual: number;
  joiningDate: string;
  status: 'Draft' | 'Pending Approval' | 'Approved' | 'Sent' | 'Accepted' | 'Declined' | 'Expired';
  createdOn: string;
  expiresOn: string;
  approvedBy?: string;
  approvedAt?: string;
  sentAt?: string;
  respondedAt?: string;
  notes?: string;
  onboardingRecordId?: string;
  employeeId?: string;
}

export interface CommLog {
  id: string;
  candidateIds: string[];
  template: string;
  subject: string;
  sentAt: string;
  sentBy: string;
}

export interface WorkflowStep {
  id: string;
  name: string;
  approverRole: string;
  slaHours: number;
  escalationRole: string;
}

export interface WorkflowDef {
  id: string;
  name: string;
  trigger: string;
  description: string;
  active: boolean;
  steps: WorkflowStep[];
  lastRunAt?: string;
}

export interface EmailTemplate {
  id: string;
  name: string;
  category: 'Recruitment' | 'Onboarding' | 'Offboarding' | 'Payroll' | 'General';
  subject: string;
  body: string;
  variables: string[];
  updatedAt: string;
}

export interface Integration {
  id: string;
  name: string;
  category: 'Accounting' | 'Payroll' | 'Calendar' | 'Communication' | 'Identity' | 'Job Boards' | 'Biometric' | 'E-signature';
  description: string;
  connected: boolean;
  lastSyncAt?: string;
  mode: 'OAuth' | 'API Key' | 'Webhook' | 'SAML';
  featured?: boolean;
}

export interface RecoveryTicket {
  id: string;
  accountId: string;
  status: 'Pending HR Approval' | 'Approved' | 'Rejected';
  createdAt: number;
  resolvedBy?: string;
  resolvedAt?: number;
}

export interface ProfileChangeRequest {
  id: string;
  employeeId: string;
  changes: Record<string, string>;
  requestedAt: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface ApiWebhook {
  id: string;
  label: string;
  url: string;
  events: string[];
  active: boolean;
  lastDeliveryAt?: string;
  secretPreview: string;
}

export interface MfaChallenge {
  accountId: string;
  otp: string;
  expiresAt: number;
  attempts: number;
  purpose: 'login' | 'recovery';
}

export interface Session {
  accountId: string;
  loginAt: number;
  lastActivity: number;
  locked: boolean;
}

export interface AppSettings {
  companyName: string;
  legalName: string;
  supportEmail: string;
  currency: 'INR' | 'USD' | 'AED' | 'GBP';
  secondaryCurrency: 'USD' | 'EUR' | 'GBP';
  financialYearStart: string;
  workingDays: string[];
  probationMonths: number;
  weeklyHourLimit: number;
  dailyHourLimit: number;
  overtimeCapWeekly: number;
  overtimeMultiplier: number;
  standardHoursPerDay: number;
  leaveCarryForwardMax: number;
  defaultLanguage: 'en' | 'hi';
  payrollCutoffDay: number;
  pfRate: number;
  professionalTax: number;
  sessionTimeoutMinutes: number;
  maxLoginAttempts: number;
  lockoutMinutes: number;
  otpValidityMinutes: number;
  companyAddress: string;
  companyTaxId: string;
  companyPhone: string;
  brandColor: string;
}

export interface AuthResult {
  ok: boolean;
  message?: string;
  stage?: 'mfa' | 'recovery_sent' | 'recovery_locked' | 'none';
  challengePreview?: string;
}

export interface AppState {
  seedVersion: number;
  initializedAt: string;
  settings: AppSettings;
  departments: Department[];
  locations: Location[];
  legalEntities: LegalEntity[];
  costCenters: CostCenter[];
  employees: Employee[];
  accounts: UserAccount[];
  auditLog: AuditEntry[];
  documents: DocumentFile[];
  onboardingTemplates: OnboardingTemplate[];
  onboardingRecords: OnboardingRecord[];
  offboardingRecords: OffboardingRecord[];
  shifts: Shift[];
  attendance: AttendanceRecord[];
  regularizationRequests: RegularizationRequest[];
  rosters: RosterEntry[];
  shiftSwaps: ShiftSwapRequest[];
  timesheets: TimesheetEntry[];
  holidays: Holiday[];
  leaveTypes: LeaveType[];
  leaveBalances: LeaveBalance[];
  leaveRequests: LeaveRequest[];
  leaveLedger: LeaveLedgerEntry[];
  payrollRuns: PayrollRun[];
  salaryRevisions: SalaryRevision[];
  expenseClaims: ExpenseClaim[];
  corpCardTransactions: CorpCardTransaction[];
  benefitPlans: BenefitPlan[];
  benefitEnrollments: BenefitEnrollment[];
  goals: Goal[];
  competencies: Competency[];
  reviewCycles: ReviewCycle[];
  reviews: Review[];
  feedback: Feedback[];
  oneOnOnes: OneOnOne[];
  pips: PIP[];
  surveys: Survey[];
  courses: Course[];
  enrollments: Enrollment[];
  successionPlans: SuccessionPlan[];
  announcements: Announcement[];
  policies: PolicyDoc[];
  tickets: HelpdeskTicket[];
  kbArticles: KBArticle[];
  notifications: NotificationItem[];
  complianceItems: ComplianceItem[];
  grievanceCases: GrievanceCase[];
  consents: ConsentRecord[];
  requisitions: Requisition[];
  recruitmentStages: string[];
  candidates: Candidate[];
  interviews: Interview[];
  scorecards: Scorecard[];
  offers: Offer[];
  commLogs: CommLog[];
  workflows: WorkflowDef[];
  emailTemplates: EmailTemplate[];
  integrations: Integration[];
  apiWebhooks: ApiWebhook[];
  recoveryTickets: RecoveryTicket[];
  profileRequests: ProfileChangeRequest[];
  // Auth/session (persisted for demo continuity)
  session: Session | null;
  mfaChallenge: MfaChallenge | null;
  recoveryOtp: string | null;
  recoveryState: {
    accountId: string;
    purpose: 'forgot_pin';
    verified: boolean;
    attemptsLeft: number;
    expiresAt: number;
  } | null;
  // UI prefs
  language: 'en' | 'hi';
  sidebarCollapsed: boolean;
}
