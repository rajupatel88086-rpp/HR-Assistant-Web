import type {
  Competency,
  Employee,
  Feedback,
  Goal,
  OneOnOne,
  PIP,
  Review,
  ReviewCycle,
  Survey,
} from '../../types';
import { d, iso, YEAR } from './ctx';

const FY = `FY ${YEAR}-${String((YEAR + 1) % 100).padStart(2, '0')}`;
export const CURRENT_CYCLE_NAME = `H2 ${FY} Performance Review`;

export const competencies: Competency[] = [
  { id: 'CMP-1', name: 'Customer Obsession', description: 'Starts with the customer, earns trust and delivers value.', category: 'Core' },
  { id: 'CMP-2', name: 'Ownership', description: 'Takes initiative, acts with urgency and never passes a problem along.', category: 'Core' },
  { id: 'CMP-3', name: 'Collaboration', description: 'Works across teams with respect, clarity and shared goals.', category: 'Core' },
  { id: 'CMP-4', name: 'Execution Excellence', description: 'Sets high standards, plans well and delivers measurable outcomes.', category: 'Core' },
  { id: 'CMP-5', name: 'Strategic Thinking', description: 'Sees the bigger picture and makes sound long-term trade-offs.', category: 'Leadership' },
  { id: 'CMP-6', name: 'Developing Others', description: 'Grows people through coaching, feedback and opportunity.', category: 'Leadership' },
];

export const reviewCycles: ReviewCycle[] = [
  {
    id: 'RWC-0', name: `FY ${YEAR - 1}-${String(YEAR % 100).padStart(2, '0')} Annual Review`, type: 'Annual', startDate: d(-300), endDate: d(-240), dueDate: d(-230),
    status: 'Completed', includeSelf: true, includePeer: false, includeManager: true, include360: false,
  },
  {
    id: 'RWC-1', name: CURRENT_CYCLE_NAME, type: 'Half-Yearly', startDate: d(-20), endDate: d(25), dueDate: d(25),
    status: 'Active', includeSelf: true, includePeer: true, includeManager: true, include360: true,
  },
];

export function buildGoals(employees: Employee[]): Goal[] {
  const id = (i: number) => employees[i].id;
  const ci = (progress: number, ownerId: string) => [
    { date: d(-28), progress: Math.round(progress * 0.45), note: 'Kick-off check-in. Scope and success measures aligned with the manager.', by: ownerId },
    { date: d(-7), progress, note: 'Latest check-in reviewed. Work is trending against the committed target.', by: ownerId },
  ];
  const g = (
    n: number, title: string, description: string, type: Goal['type'], ownerIdx: number, parentId: string | null, progress: number, target: string, unit: string, status: Goal['status'], dueOff: number, weight: number
  ): Goal => ({
    id: `GOAL-${String(n).padStart(3, '0')}`, title, description, type, ownerId: id(ownerIdx), parentGoalId: parentId,
    cycle: `H2 ${FY}`, progress, target, unit, status, dueDate: d(dueOff), weight, checkIns: ci(progress, id(ownerIdx)),
  });
  return [
    g(1, 'Grow ARR to ₹120 Cr', 'Expand enterprise logos and net revenue retention across India and APAC.', 'OKR', 0, null, 68, '₹120 Cr ARR', 'ARR', 'On Track', 95, 40),
    g(2, 'Reach 92% employee retention', 'Reduce regrettable attrition through career paths, manager coaching and listening loops.', 'OKR', 2, null, 81, '92% retention', '%', 'On Track', 95, 30),
    g(3, 'Launch Nova AI platform to 100 customers', 'Ship the AI insights suite to 100 paying customers with strong activation.', 'OKR', 8, null, 57, '100 customers', 'customers', 'At Risk', 70, 40),
    g(4, 'Achieve 99.95% platform reliability', 'Improve availability, incident response and error budgets for all production services.', 'KPI', 4, 'GOAL-003', 76, '99.95% uptime', '%', 'On Track', 80, 35),
    g(5, 'Increase new-user activation to 65%', 'Redesign onboarding and first-week value moments to lift activation.', 'KPI', 9, 'GOAL-001', 62, '65% activation', '%', 'On Track', 80, 30),
    g(6, 'Close ₹28 Cr new ARR in H2', 'Win new enterprise logos and expand top 25 accounts.', 'KPI', 10, 'GOAL-001', 71, '₹28 Cr new ARR', 'ARR', 'On Track', 85, 45),
    g(7, 'Raise eNPS to 45+', 'Act on pulse feedback and strengthen recognition and wellbeing programs.', 'KPI', 2, 'GOAL-002', 66, '+45 eNPS', 'eNPS', 'On Track', 90, 25),
    g(8, 'Reduce p95 API latency to 250ms', 'Optimise hot paths, add caching and improve observability for core APIs.', 'KPI', 19, 'GOAL-004', 84, '250ms p95', 'ms', 'On Track', 50, 30),
    g(9, 'Ship Design System v2 across 4 products', 'Unify components, tokens and accessibility patterns for all product surfaces.', 'OKR', 20, 'GOAL-004', 65, '4 products migrated', 'products', 'On Track', 60, 25),
    g(10, 'Redesign onboarding to lift activation +15%', 'Rebuild the first-run experience for new workspace admins and members.', 'OKR', 5, 'GOAL-005', 70, '+15% activation', '%', 'On Track', 45, 35),
    g(11, 'Migrate billing to usage-based pricing', 'Move 80% of eligible accounts to usage-based billing with accurate metering.', 'OKR', 25, 'GOAL-004', 45, '80% accounts migrated', '%', 'At Risk', 55, 30),
    g(12, 'Zero Sev-1 incidents for two quarters', 'Harden change management, run game days and close all critical action items.', 'KPI', 21, 'GOAL-004', 90, '0 Sev-1 incidents', 'incidents', 'On Track', 70, 20),
    g(13, 'Deliver 400 qualified MQLs in H2', 'Scale content, events and performance campaigns for the enterprise segment.', 'KPI', 44, 'GOAL-006', 58, '400 MQLs', 'MQLs', 'On Track', 70, 25),
    g(14, 'Attain 110% of enterprise quota', 'Build pipeline coverage and close strategic accounts in the West region.', 'KPI', 39, 'GOAL-006', 73, '110% quota', '%', 'On Track', 85, 40),
    g(15, 'POSH training completion at 100%', 'Ensure every employee completes the annual POSH refresher before year end.', 'KPI', 2, 'GOAL-002', 88, '100% completion', '%', 'On Track', 12, 15),
    g(16, 'Publish 12 customer stories', 'Create evidence-rich case studies with measurable customer outcomes.', 'KPI', 45, 'GOAL-006', 50, '12 stories', 'stories', 'Off Track', 35, 20),
    g(17, 'Improve sprint predictability to 90%', 'Refine estimation and reduce carry-over across the platform squad.', 'KPI', 4, 'GOAL-004', 74, '90% predictability', '%', 'On Track', 65, 15),
  ];
}

export function buildReviews(employees: Employee[]): Review[] {
  const reviews: Review[] = [];
  const C = competencies.map((c) => c.id);
  const ratingsFor = (seed: number) => Object.fromEntries(C.map((c, i) => [c, Math.min(5, 3 + ((seed + i) % 3))]));
  const avg = (r: Record<string, number>) => (Object.keys(r).length ? Math.round((Object.values(r).reduce((a, b) => a + b, 0) / Object.keys(r).length) * 10) / 10 : 0);
  const active = employees.filter((e) => e.status !== 'Terminated');

  active.forEach((emp, i) => {
    // Self review — current cycle
    const selfPending = i % 7 === 0 && emp.id !== 'EMP-0005';
    const selfInProgress = emp.id === 'EMP-0006';
    const selfRatings = selfInProgress ? { 'CMP-1': 4, 'CMP-2': 4, 'CMP-4': 4 } : selfPending ? {} : ratingsFor(i + 1);
    reviews.push({
      id: `RV-${emp.id}-self`, cycleId: 'RWC-1', employeeId: emp.id, reviewerId: emp.id, type: 'Self',
      status: selfInProgress ? 'In Progress' : selfPending ? 'Pending' : i % 4 === 0 ? 'Acknowledged' : 'Submitted',
      ratings: selfRatings, overall: avg(selfRatings),
      strengths: selfPending ? '' : 'Delivered my committed goals with consistent quality and collaborated well across teams.',
      improvements: selfPending ? '' : 'I want to improve how early I flag risks and ask for help when priorities shift.',
      submittedAt: selfPending || selfInProgress ? undefined : iso(-9 + (i % 7), 18, 0),
    });

    // Manager review — current cycle
    if (emp.managerId) {
      const pending = emp.managerId === employees[4].id || ['EMP-0005', 'EMP-0006', 'EMP-0019', 'EMP-0020', 'EMP-0021'].includes(emp.id) || i % 3 !== 0;
      const ratings = pending ? {} : ratingsFor(i + 2);
      reviews.push({
        id: `RV-${emp.id}-mgr`, cycleId: 'RWC-1', employeeId: emp.id, reviewerId: emp.managerId, type: 'Manager',
        status: pending ? 'Pending' : i % 5 === 0 ? 'Acknowledged' : 'Submitted', ratings, overall: pending ? 0 : Math.min(5, avg(ratings) + (i % 4 === 0 ? 0.2 : 0)),
        strengths: pending ? '' : 'Consistently owns outcomes, raises the quality bar and lifts the people around them.',
        improvements: pending ? '' : 'Next half: delegate more deliberately and build a stronger external perspective.',
        submittedAt: pending ? undefined : iso(-8 + (i % 6), 17, 30),
      });
    }
  });

  // Peer feedback for key demo personas
  reviews.push({
    id: 'RV-EMP-0006-peer-1', cycleId: 'RWC-1', employeeId: 'EMP-0006', reviewerId: 'EMP-0036', type: 'Peer', status: 'Submitted',
    ratings: { 'CMP-1': 5, 'CMP-2': 4, 'CMP-3': 5, 'CMP-4': 4 }, overall: 4.5,
    strengths: 'Sneha turns ambiguous problems into clear, testable flows. Her design critiques are generous and specific.', improvements: 'Could share early explorations more often so engineering can plan ahead.', submittedAt: iso(-3, 16, 0),
  });
  reviews.push({
    id: 'RV-EMP-0005-peer-1', cycleId: 'RWC-1', employeeId: 'EMP-0005', reviewerId: 'EMP-0021', type: 'Peer', status: 'Submitted',
    ratings: { 'CMP-2': 5, 'CMP-3': 4, 'CMP-4': 5, 'CMP-6': 4 }, overall: 4.5,
    strengths: 'Arjun protects focus time and explains the why behind priorities. Escalations are handled calmly.', improvements: 'More frequent skip-level feedback would help the wider team.', submittedAt: iso(-2, 14, 0),
  });
  reviews.push({
    id: 'RV-EMP-0006-360-1', cycleId: 'RWC-1', employeeId: 'EMP-0006', reviewerId: 'EMP-0009', type: '360', status: 'In Progress',
    ratings: { 'CMP-1': 5, 'CMP-4': 4 }, overall: 4.5, strengths: 'Strong customer instinct.', improvements: '', submittedAt: undefined,
  });

  // Previous completed cycle — manager ratings for calibration history
  active.forEach((emp, i) => {
    if (!emp.managerId) return;
    const ratings = ratingsFor(i + 4);
    reviews.push({
      id: `RV-${emp.id}-prev`, cycleId: 'RWC-0', employeeId: emp.id, reviewerId: emp.managerId, type: 'Manager', status: 'Acknowledged',
      ratings, overall: Math.min(5, avg(ratings)), strengths: 'Strong year overall.', improvements: 'Continue building depth in cross-functional leadership.', submittedAt: iso(-242, 15, 0), calibratedRating: i % 9 === 0 ? Math.max(3, Math.min(5, avg(ratings) - 0.4)) : avg(ratings),
    });
  });

  return reviews;
}

export function buildFeedback(employees: Employee[]): Feedback[] {
  const id = (i: number) => employees[i].id;
  return [
    { id: 'FB-001', fromId: id(9), toId: id(5), type: 'Recognition', message: 'Sneha’s onboarding redesign cut time-to-first-value in usability tests from 9 minutes to under 5. Outstanding craft and customer empathy!', visibility: 'Public', date: iso(-1, 16, 20), likes: [id(4), id(6), id(35), id(36), id(32)] },
    { id: 'FB-002', fromId: id(19), toId: id(21), type: 'Praise', message: 'Karthik rebuilt our deployment pipeline overnight and stayed calm through the release. Zero downtime on Atlas API v2.', visibility: 'Public', date: iso(-2, 11, 5), likes: [id(4), id(20), id(22)] },
    { id: 'FB-003', fromId: id(10), toId: id(38), type: 'Praise', message: 'Karan’s enterprise playbook helped us close the Thermax expansion. The discovery notes were board-ready.', visibility: 'Public', date: iso(-3, 18, 10), likes: [id(39), id(42), id(43)] },
    { id: 'FB-004', fromId: id(4), toId: id(20), type: 'Recognition', message: 'Anjali unblocked the design system migration for three squads in one week. Huge impact on the release.', visibility: 'Public', date: iso(-4, 12, 45), likes: [id(5), id(23), id(26), id(35)] },
    { id: 'FB-005', fromId: id(2), toId: id(6), type: 'Praise', message: 'Kavya filled two critical backend roles in under 30 days while keeping candidate experience scores above 4.5.', visibility: 'Public', date: iso(-5, 15, 30), likes: [id(4), id(0)] },
    { id: 'FB-006', fromId: id(25), toId: id(24), type: 'Constructive', message: 'Shreya, please add regression checks for billing edge cases to the release checklist. It will save us a hotfix cycle.', visibility: 'Manager Only', date: iso(-6, 10, 0), likes: [] },
    { id: 'FB-007', fromId: id(39), toId: id(41), type: 'Praise', message: 'Nikita booked 14 qualified meetings last week — brilliant research on every prospect.', visibility: 'Public', date: iso(-1, 17, 15), likes: [id(38), id(40)] },
  ];
}

export function buildOneOnOnes(employees: Employee[]): OneOnOne[] {
  const id = (i: number) => employees[i].id;
  return [
    {
      id: 'OOO-001', managerId: id(4), employeeId: id(6), date: d(2), agenda: 'Onboarding progress, first design review, 30-day goals', notes: '', status: 'Scheduled',
      actionItems: [{ id: 'OOO-A1', text: 'Share onboarding journey walkthrough with Arjun’s team', done: false, dueDate: d(4) }, { id: 'OOO-A2', text: 'Pick a mentor from the design guild', done: false, dueDate: d(10) }],
    },
    {
      id: 'OOO-002', managerId: id(4), employeeId: id(19), date: d(3), agenda: 'Sprint load, career path to Staff Engineer, conference budget', notes: '', status: 'Scheduled',
      actionItems: [{ id: 'OOO-A3', text: 'Draft Staff Engineer impact rubric', done: false, dueDate: d(12) }],
    },
    {
      id: 'OOO-003', managerId: id(4), employeeId: id(20), date: d(-7), agenda: 'Design system rollout and promotion readiness', notes: 'Anjali has clearly stepped into a senior role. Design system v2 is 65% migrated. Agreed to pair her with a product manager for roadmap communication.', status: 'Completed',
      actionItems: [{ id: 'OOO-A4', text: 'Present migration plan at engineering all-hands', done: true, dueDate: d(-3) }, { id: 'OOO-A5', text: 'Identify a stretch project for next quarter', done: false, dueDate: d(14) }],
    },
    {
      id: 'OOO-004', managerId: id(9), employeeId: id(5), date: d(-5), agenda: 'First 45 days, onboarding redesign ownership, design guild', notes: 'Sneha is ramping up quickly. She will own the onboarding redesign goal and present at the next product review.', status: 'Completed',
      actionItems: [{ id: 'OOO-A6', text: 'Share onboarding redesign plan with engineering', done: true, dueDate: d(-1) }, { id: 'OOO-A7', text: 'Schedule weekly critique slot', done: true, dueDate: d(-2) }],
    },
  ];
}

export function buildPips(employees: Employee[]): PIP[] {
  return [
    {
      id: 'PIP-001', employeeId: employees[40].id, managerId: employees[38].id, startDate: d(-20), endDate: d(40),
      concerns: 'Quota attainment at 51% for the last two quarters; pipeline hygiene and CRM updates are inconsistent.',
      expectations: '1) Close at least 2 qualified SMB deals by the end of the plan. 2) Update all opportunities in CRM within 24 hours. 3) Complete consultative selling training and weekly call reviews.',
      status: 'Active', checkIns: [{ date: d(-6), note: 'Week 2 review: improved CRM hygiene; pipeline coverage now 2.1×. Two proposals submitted.', by: 'Karan Bhatia' }],
    },
  ];
}

export function buildSurveys(): Survey[] {
  const texts = ['More async meeting-free focus blocks.', 'Faster laptop refresh cycle.', 'Clearer career path for designers.', 'More team offsites.', 'Keep the hybrid flexibility.', 'Recognition should be more frequent.'];
  const responses = Array.from({ length: 45 }, (_, i) => ({
    id: `SR-${i + 1}`,
    submittedAt: iso(-9 + (i % 9), 10 + (i % 8), (i * 7) % 60),
    answers: {
      q1: i < 26 ? 9 + (i % 2) : i < 37 ? 7 + (i % 2) : i % 7,
      q2: 3 + (i % 3),
      q3: 3 + ((i + 1) % 3),
      q4: texts[i % texts.length],
    } as Record<string, string | number>,
  }));
  const responses2 = Array.from({ length: 22 }, (_, i) => ({
    id: `SR2-${i + 1}`,
    submittedAt: iso(-40 + (i % 8), 12, (i * 5) % 60),
    answers: { q1: 3 + (i % 3), q2: 3 + ((i + 1) % 3), q3: 4 - (i % 2), q4: ['Clear goals', 'Regular feedback', 'Trust and autonomy'][i % 3] } as Record<string, string | number>,
  }));
  return [
    {
      id: 'SURV-001', title: 'December pulse check', description: 'A quick 2-minute check on how you are feeling about work this month. Responses are anonymous.', type: 'Pulse', anonymous: true, status: 'Active', startDate: d(-10), endDate: d(4), audienceDept: 'all',
      questions: [
        { id: 'q1', text: 'How likely are you to recommend NovaOrbit as a place to work?', type: 'eNPS' },
        { id: 'q2', text: 'I feel recognised for the contributions I make.', type: 'Rating' },
        { id: 'q3', text: 'My manager actively supports my growth and development.', type: 'Rating' },
        { id: 'q4', text: 'One thing we can do better?', type: 'Text' },
      ],
      responses,
    },
    {
      id: 'SURV-002', title: 'Manager effectiveness survey', description: 'Confidential feedback on manager behaviours, clarity and support.', type: 'Engagement', anonymous: true, status: 'Closed', startDate: d(-45), endDate: d(-30), audienceDept: 'all',
      questions: [
        { id: 'q1', text: 'My manager sets clear expectations.', type: 'Rating' },
        { id: 'q2', text: 'I receive useful feedback from my manager.', type: 'Rating' },
        { id: 'q3', text: 'I feel safe to raise concerns with my manager.', type: 'Rating' },
        { id: 'q4', text: 'What is one thing your manager does well?', type: 'Text' },
      ],
      responses: responses2,
    },
    {
      id: 'SURV-003', title: 'Benefits feedback — listening round', description: 'Help us shape the 2027 benefits renewal. Open to all employees.', type: 'Pulse', anonymous: false, status: 'Draft', startDate: d(6), endDate: d(20), audienceDept: 'all',
      questions: [
        { id: 'q1', text: 'Which benefit matters most to you?', type: 'Text' },
        { id: 'q2', text: 'The benefits offered meet my family’s needs.', type: 'Rating' },
      ],
      responses: [],
    },
  ];
}
