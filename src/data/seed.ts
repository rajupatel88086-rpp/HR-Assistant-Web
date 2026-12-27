import type { AppState } from '../types';
import { prevMonthKey } from '../lib/utils';
import { NOW, TODAY } from './seed/ctx';
import {
  accounts,
  costCenters,
  departments,
  employees,
  legalEntities,
  locations,
  settings,
} from './seed/base';
import { leaveTypes as seedLeaveTypes } from './seed/leave';
import { holidays, shifts } from './seed/attendance';
import { benefitPlans, salaryRevisions } from './seed/pay';
import { recruitmentStages } from './seed/recruitment';
import {
  apiWebhooks,
  emailTemplates,
  integrations,
  onboardingTemplates,
  workflows,
} from './seed/lifecycle';
import { competencies, reviewCycles } from './seed/performance';
import { courses } from './seed/learning';
import { buildPolicies, kbArticles } from './seed/engage';

export const SEED_VERSION = 5;

export function createInitialState(): AppState {
  // Master/configuration data is kept so the app is usable out of the box.
  // Transactional demo records (requests, runs, tickets, audit history, etc.)
  // are cleared so a fresh instance starts clean.
  return {
    seedVersion: SEED_VERSION,
    initializedAt: NOW.toISOString(),
    settings,
    departments,
    locations,
    legalEntities,
    costCenters,
    employees,
    accounts,
    auditLog: [],
    documents: [],
    onboardingTemplates,
    onboardingRecords: [],
    offboardingRecords: [],
    shifts,
    attendance: [],
    regularizationRequests: [],
    rosters: [],
    shiftSwaps: [],
    timesheets: [],
    holidays,
    leaveTypes: seedLeaveTypes,
    leaveBalances: [],
    leaveRequests: [],
    leaveLedger: [],
    payrollRuns: [],
    salaryRevisions: [],
    expenseClaims: [],
    corpCardTransactions: [],
    benefitPlans,
    benefitEnrollments: [],
    goals: [],
    competencies,
    reviewCycles,
    reviews: [],
    feedback: [],
    oneOnOnes: [],
    pips: [],
    surveys: [],
    courses,
    enrollments: [],
    successionPlans: [],
    announcements: [],
    policies: buildPolicies(),
    tickets: [],
    kbArticles,
    notifications: [],
    complianceItems: [],
    grievanceCases: [],
    consents: [],
    requisitions: [],
    recruitmentStages,
    candidates: [],
    interviews: [],
    scorecards: [],
    offers: [],
    commLogs: [],
    workflows,
    emailTemplates,
    integrations,
    apiWebhooks,
    recoveryTickets: [],
    profileRequests: [],
    session: null,
    mfaChallenge: null,
    recoveryOtp: null,
    recoveryState: null,
    language: 'en',
    sidebarCollapsed: false,
  };
}

export const INITIAL_STATE = createInitialState();