import type {
  Candidate,
  CommLog,
  Employee,
  Interview,
  Offer,
  Requisition,
  Scorecard,
} from '../../types';
import { d, iso } from './ctx';

export const recruitmentStages = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired'];

export function buildRequisitions(employees: Employee[]): Requisition[] {
  const id = (i: number) => employees[i].id;
  const chain = (items: [string, number, 'Pending' | 'Approved'][]) => items.map(([role, empIdx, status]) => ({ role, approverId: id(empIdx), status }));
  const approvedChain = (hm: number) => chain([['Hiring Manager', hm, 'Approved'], ['Finance', 11, 'Approved'], ['HR Admin', 2, 'Approved'], ['Executive', 0, 'Approved']]);

  return [
    {
      id: 'REQ-001', title: 'Senior Backend Engineer', departmentId: 'DEPT-ENG', locationId: 'LOC-BLR', employmentType: 'Full-time', openings: 2, budgetAnnual: 6800000,
      hiringManagerId: id(4), recruiterId: id(6), priority: 'High', status: 'Open', createdOn: d(-25), targetDate: d(20),
      description: 'Own the design and delivery of high-throughput services behind the NovaOrbit platform. You will work across API, billing and event-driven systems with a strong focus on reliability.',
      requirements: ['5+ years of backend engineering experience', 'Strong Node.js or Go with PostgreSQL', 'Experience with distributed systems and event streaming', 'Ownership mindset and clear written communication'],
      approvalChain: approvedChain(4), published: { careerPage: true, linkedin: true, naukri: true, indeed: false },
    },
    {
      id: 'REQ-002', title: 'Product Designer', departmentId: 'DEPT-PROD', locationId: 'LOC-REM', employmentType: 'Full-time', openings: 1, budgetAnnual: 2800000,
      hiringManagerId: id(9), recruiterId: id(6), priority: 'Medium', status: 'Open', createdOn: d(-28), targetDate: d(12),
      description: 'Shape end-to-end experiences for the NovaOrbit activation journey. You will partner closely with product and engineering to turn complex workflows into simple, delightful interfaces.',
      requirements: ['4+ years of product design experience', 'Strong Figma and design systems craft', 'Experience running discovery and usability sessions', 'Portfolio showing shipped B2B or SaaS work'],
      approvalChain: approvedChain(9), published: { careerPage: true, linkedin: true, naukri: false, indeed: false },
    },
    {
      id: 'REQ-003', title: 'Enterprise Sales Manager', departmentId: 'DEPT-SALES', locationId: 'LOC-MUM', employmentType: 'Full-time', openings: 1, budgetAnnual: 4400000,
      hiringManagerId: id(10), recruiterId: id(6), priority: 'High', status: 'Open', createdOn: d(-32), targetDate: d(18),
      description: 'Lead enterprise account strategy for the West India region. You will manage a named account list, build multi-threaded relationships and close six-figure ARR deals.',
      requirements: ['7+ years of enterprise SaaS sales experience', 'Track record of closing ₹1 Cr+ deals', 'Strong discovery and MEDDIC discipline', 'Experience with Salesforce or similar CRM'],
      approvalChain: approvedChain(10), published: { careerPage: true, linkedin: true, naukri: false, indeed: true },
    },
    {
      id: 'REQ-004', title: 'HR Operations Executive', departmentId: 'DEPT-PEOPLE', locationId: 'LOC-BLR', employmentType: 'Full-time', openings: 1, budgetAnnual: 1400000,
      hiringManagerId: id(2), recruiterId: id(6), priority: 'Low', status: 'Pending Approval', createdOn: d(-6), targetDate: d(35),
      description: 'Run day-to-day HR operations with accuracy and care — onboarding, employee records, helpdesk and HRIS data quality.',
      requirements: ['2–4 years of HR operations experience', 'Strong Excel/Sheets and HRIS exposure', 'High attention to detail', 'Excellent written communication'],
      approvalChain: chain([['Hiring Manager', 2, 'Approved'], ['Finance', 11, 'Pending'], ['HR Admin', 2, 'Pending']]),
      published: { careerPage: false, linkedin: false, naukri: false, indeed: false },
    },
    {
      id: 'REQ-005', title: 'Product Analyst', departmentId: 'DEPT-PROD', locationId: 'LOC-GGN', employmentType: 'Full-time', openings: 1, budgetAnnual: 1900000,
      hiringManagerId: id(9), recruiterId: id(6), priority: 'Medium', status: 'Approved', createdOn: d(-14), targetDate: d(30),
      description: 'Turn product data into decisions. Build dashboards, design experiments and partner with product managers on activation and retention.',
      requirements: ['2–4 years in product or business analytics', 'Advanced SQL and experimentation fundamentals', 'Hands-on with Amplitude or Mixpanel', 'Storytelling with data'],
      approvalChain: approvedChain(9), published: { careerPage: false, linkedin: false, naukri: false, indeed: false },
    },
    {
      id: 'REQ-006', title: 'DevSecOps Engineer', departmentId: 'DEPT-ENG', locationId: 'LOC-PUNE', employmentType: 'Full-time', openings: 1, budgetAnnual: 3600000,
      hiringManagerId: id(4), recruiterId: id(6), priority: 'Urgent', status: 'Pending Approval', createdOn: d(-3), targetDate: d(40),
      description: 'Embed security into the delivery pipeline. Own SAST/DAST tooling, secrets management, cloud posture and incident readiness.',
      requirements: ['4+ years in DevOps or platform security', 'Hands-on AWS, Kubernetes and Terraform', 'Experience with OWASP Top 10 and threat modelling', 'Great cross-team collaboration'],
      approvalChain: chain([['Hiring Manager', 4, 'Approved'], ['Finance', 11, 'Pending'], ['HR Admin', 2, 'Pending'], ['Executive', 0, 'Pending']]),
      published: { careerPage: false, linkedin: false, naukri: false, indeed: false },
    },
    {
      id: 'REQ-007', title: 'Customer Success Manager', departmentId: 'DEPT-CS', locationId: 'LOC-MUM', employmentType: 'Full-time', openings: 1, budgetAnnual: 2200000,
      hiringManagerId: id(10), recruiterId: id(6), priority: 'Medium', status: 'Closed', createdOn: d(-64), targetDate: d(-8),
      description: 'Partner with strategic customers to drive adoption, retention and expansion across the NovaOrbit platform.',
      requirements: ['3+ years in customer success for a B2B SaaS product', 'Strong executive communication', 'Comfort with data and QBR facilitation'],
      approvalChain: approvedChain(10), published: { careerPage: false, linkedin: false, naukri: false, indeed: false },
    },
  ];
}

export function buildCandidates(): Candidate[] {
  const c = (
    n: number, name: string, req: string, source: Candidate['source'], stage: string, appliedOff: number,
    rating: number, skills: string, company: string, exp: number, expectedCtc: number, notice: number, loc: string,
    extra: Partial<Candidate> = {}
  ): Candidate => ({
    id: `CAND-${String(n).padStart(3, '0')}`,
    name, email: `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@gmail.com`, phone: `+91 9${String(800000000 + n * 7919123).slice(0, 9)}`,
    requisitionId: req, source, stage, appliedOn: d(appliedOff), resumeName: `${name.replace(/[^A-Za-z]+/g, '_')}_Resume.pdf`,
    rating, skills: skills.split(', '), currentCompany: company, experienceYears: exp, expectedCtc, noticePeriodDays: notice,
    currentLocation: loc, notes: [], ...extra,
  });

  return [
    c(1, 'Aarav Kulkarni', 'REQ-001', 'LinkedIn', 'Interview', -20, 4.5, 'Node.js, Go, Kafka, PostgreSQL', 'Flipkart', 6.5, 3400000, 30, 'Bengaluru', { notes: [{ date: d(-6), by: 'Arjun Mehta', text: 'Strong system design fundamentals. Good ownership stories from the payments platform.' }], parsed: true }),
    c(2, 'Megha Raut', 'REQ-001', 'Naukri', 'Screening', -9, 4, 'Java, Spring Boot, AWS', 'Zoho', 5, 3000000, 45, 'Pune', { parsed: true }),
    c(3, 'Siddhant Rao', 'REQ-001', 'Referral', 'Interview', -15, 4.2, 'Node.js, TypeScript, Redis', 'Razorpay', 5.5, 3300000, 30, 'Bengaluru', { notes: [{ date: d(-4), by: 'Arjun Mehta', text: 'Referred by Rohit. Solid backend depth, good async communication.' }], parsed: true }),
    c(4, 'Naina Kapoor', 'REQ-002', 'Career Page', 'Offer', -28, 4.6, 'Figma, Design Systems, Prototyping', 'Freshworks', 5, 2400000, 30, 'Remote', { notes: [{ date: d(-2), by: 'Kavya Reddy', text: 'Offer accepted. Joining in two weeks. Initiating pre-boarding.' }], parsed: true }),
    c(5, 'Rhea Dsouza', 'REQ-002', 'LinkedIn', 'Interview', -12, 4.1, 'UX Research, Figma, Wireframing', 'Zeta', 4, 2100000, 30, 'Mumbai', { parsed: true }),
    c(6, 'Vivek Menon', 'REQ-003', 'LinkedIn', 'Interview', -18, 4.3, 'Enterprise Sales, SaaS, CRM', 'Salesforce', 8, 4000000, 60, 'Mumbai', { notes: [{ date: d(-3), by: 'Meera Kapoor', text: 'Strong enterprise network in BFSI. Needs to sharpen commercial structuring.' }], parsed: true }),
    c(7, 'Aditi Sharma', 'REQ-003', 'Naukri', 'Screening', -7, 3.9, 'B2B Sales, Account Management', 'Darwinbox', 6, 3600000, 30, 'Mumbai'),
    c(8, 'Rohan Deshmukh', 'REQ-001', 'Career Page', 'Applied', -3, 0, 'Node.js, MySQL', 'TCS', 3, 2200000, 60, 'Bengaluru'),
    c(9, 'Simran Gill', 'REQ-002', 'LinkedIn', 'Applied', -2, 0, 'Figma, Illustration, UI Design', 'Paytm', 3, 1600000, 30, 'Gurugram'),
    c(10, 'Kabir Anand', 'REQ-003', 'Indeed', 'Offer', -32, 4.4, 'Enterprise Sales, Fintech', 'Mphasis', 9, 4200000, 45, 'Mumbai', { notes: [{ date: d(-3), by: 'Kavya Reddy', text: 'Candidate declined — accepted a counter-offer.' }] }),
    c(11, 'Tanya Mehra', 'REQ-003', 'Referral', 'Interview', -14, 4.0, 'SaaS Sales, Mid-market', 'Zoho', 5, 2800000, 30, 'Mumbai'),
    c(12, 'Priyanka Nair', 'REQ-001', 'Naukri', 'Rejected', -22, 2.8, 'PHP, Laravel', 'Wipro', 4, 2000000, 30, 'Kochi', { rejectedReason: 'Skill set does not match the backend stack' }),
    c(13, 'Harshit Bansal', 'REQ-003', 'Career Page', 'Rejected', -24, 2.5, 'Retail Sales', 'Reliance Retail', 3, 1800000, 15, 'Delhi', { rejectedReason: 'Not enough enterprise SaaS experience' }),
    c(14, 'Nikhil Rawat', 'REQ-001', 'LinkedIn', 'Withdrawn', -17, 3.8, 'Node.js, AWS', 'Swiggy', 5, 3100000, 30, 'Bengaluru', { rejectedReason: 'Candidate withdrew — accepted another offer' }),
    c(15, 'Dev Patel', 'REQ-002', 'Referral', 'Screening', -6, 4.0, 'Figma, Prototyping, Motion', 'CRED', 3.5, 1900000, 30, 'Bengaluru'),
    c(16, 'Anushka Sen', 'REQ-003', 'LinkedIn', 'Applied', -4, 0, 'B2B Sales, CRM', 'ThoughtSpot', 4, 2600000, 30, 'Bengaluru'),
    c(17, 'Yuvraj Singh', 'REQ-001', 'Indeed', 'Screening', -10, 3.7, 'Java, Kafka, AWS', 'PayU', 4.5, 2900000, 45, 'Gurugram'),
    c(18, 'Meera Joshi', 'REQ-002', 'Naukri', 'Interview', -11, 4.2, 'Product Design, UX, Figma', 'PhonePe', 4.5, 2200000, 30, 'Pune', { notes: [{ date: d(-2), by: 'Nikhil Verma', text: 'Very strong craft and thoughtful trade-off conversations.' }] }),
    c(19, 'Arjun Nair', 'REQ-001', 'LinkedIn', 'Applied', -1, 0, 'Go, Kubernetes, gRPC', 'Ola', 4, 2800000, 30, 'Bengaluru'),
  ];
}

export function buildInterviews(employees: Employee[]): Interview[] {
  const id = (i: number) => employees[i].id;
  return [
    { id: 'INT-001', candidateId: 'CAND-001', requisitionId: 'REQ-001', round: 'Technical Round 1', dateTime: iso(-6, 11, 0), durationMins: 60, mode: 'Video', meetingLink: 'https://meet.google.com/abc-defg-hij', panelIds: [id(4), id(19)], status: 'Completed', calendarSynced: true },
    { id: 'INT-002', candidateId: 'CAND-001', requisitionId: 'REQ-001', round: 'System Design', dateTime: iso(1, 15, 0), durationMins: 75, mode: 'Video', meetingLink: 'https://meet.google.com/xyz-qwer-tyu', panelIds: [id(4), id(21)], status: 'Scheduled', calendarSynced: true },
    { id: 'INT-003', candidateId: 'CAND-003', requisitionId: 'REQ-001', round: 'Technical Round 1', dateTime: iso(-4, 14, 30), durationMins: 60, mode: 'Video', meetingLink: 'https://meet.google.com/rty-uio-pas', panelIds: [id(4), id(20)], status: 'Completed', calendarSynced: true },
    { id: 'INT-004', candidateId: 'CAND-003', requisitionId: 'REQ-001', round: 'Hiring Manager Round', dateTime: iso(2, 11, 30), durationMins: 45, mode: 'Video', meetingLink: 'https://meet.google.com/hjk-lmn-opq', panelIds: [id(4)], status: 'Scheduled', calendarSynced: false },
    { id: 'INT-005', candidateId: 'CAND-005', requisitionId: 'REQ-002', round: 'Portfolio Review', dateTime: iso(1, 11, 0), durationMins: 60, mode: 'Video', meetingLink: 'https://meet.google.com/dfg-hjk-lmn', panelIds: [id(9), id(5)], status: 'Scheduled', calendarSynced: true },
    { id: 'INT-006', candidateId: 'CAND-005', requisitionId: 'REQ-002', round: 'Design Challenge', dateTime: iso(-5, 15, 0), durationMins: 90, mode: 'Video', meetingLink: 'https://meet.google.com/qwe-rty-uio', panelIds: [id(9), id(35)], status: 'Completed', calendarSynced: true },
    { id: 'INT-007', candidateId: 'CAND-006', requisitionId: 'REQ-003', round: 'Sales Panel', dateTime: iso(3, 16, 0), durationMins: 60, mode: 'Onsite', panelIds: [id(10), id(38)], status: 'Scheduled', calendarSynced: true },
    { id: 'INT-008', candidateId: 'CAND-006', requisitionId: 'REQ-003', round: 'Pipeline Review', dateTime: iso(-3, 12, 0), durationMins: 45, mode: 'Video', meetingLink: 'https://meet.google.com/poi-uyt-rew', panelIds: [id(10)], status: 'Completed', calendarSynced: true },
    { id: 'INT-009', candidateId: 'CAND-015', requisitionId: 'REQ-002', round: 'Portfolio Review', dateTime: iso(4, 10, 30), durationMins: 60, mode: 'Video', meetingLink: 'https://meet.google.com/lkj-hgf-dsa', panelIds: [id(9), id(35)], status: 'Scheduled', calendarSynced: false },
    { id: 'INT-010', candidateId: 'CAND-011', requisitionId: 'REQ-003', round: 'Sales Panel', dateTime: iso(5, 14, 0), durationMins: 60, mode: 'Onsite', panelIds: [id(10), id(38)], status: 'Scheduled', calendarSynced: false },
    { id: 'INT-011', candidateId: 'CAND-018', requisitionId: 'REQ-002', round: 'Portfolio Review', dateTime: iso(2, 14, 0), durationMins: 60, mode: 'Video', meetingLink: 'https://meet.google.com/mnb-vcx-zxc', panelIds: [id(9), id(5)], status: 'Scheduled', calendarSynced: true },
    { id: 'INT-012', candidateId: 'CAND-018', requisitionId: 'REQ-002', round: 'Design Challenge', dateTime: iso(-7, 11, 0), durationMins: 90, mode: 'Video', meetingLink: 'https://meet.google.com/asd-fgh-jkl', panelIds: [id(9), id(34)], status: 'Completed', calendarSynced: true },
  ];
}

export function buildScorecards(employees: Employee[]): Scorecard[] {
  const id = (i: number) => employees[i].id;
  const sc = (n: number, cand: string, interview: string, interviewerIdx: number, ratings: number[], rec: Scorecard['recommendation'], strengths: string, concerns: string): Scorecard => ({
    id: `SC-${String(n).padStart(3, '0')}`, candidateId: cand, interviewId: interview, interviewerId: id(interviewerIdx),
    competencies: { technical: ratings[0], problemSolving: ratings[1], communication: ratings[2], ownership: ratings[3], cultureFit: ratings[4] },
    strengths, concerns, recommendation: rec, submittedAt: iso(-5 + (n % 4), 17, 0),
  });
  return [
    sc(1, 'CAND-001', 'INT-001', 4, [5, 5, 4, 4, 5], 'Strong Yes', 'Excellent breakdown of a rate limiter. Clear trade-off thinking and strong ownership examples.', 'Limited exposure to Go in production, but strong fundamentals.'),
    sc(2, 'CAND-001', 'INT-001', 19, [4, 5, 4, 4, 5], 'Yes', 'Asked sharp clarifying questions and handled failure scenarios well.', 'Could go deeper on observability tooling.'),
    sc(3, 'CAND-003', 'INT-003', 4, [4, 4, 5, 4, 5], 'Yes', 'Very good communication and pragmatic design choices. Strong referral signal.', 'Needs mentoring on large-scale data modelling.'),
    sc(4, 'CAND-005', 'INT-006', 35, [4, 3, 4, 4, 5], 'Yes', 'Thoughtful research-led approach and polished visual craft.', 'Design challenge was slightly over-scoped; prioritization could improve.'),
    sc(5, 'CAND-006', 'INT-008', 10, [4, 4, 5, 4, 4], 'Yes', 'Strong enterprise discovery and confident executive presence.', 'Deal structuring experience is mostly mid-market.'),
    sc(6, 'CAND-018', 'INT-012', 34, [5, 4, 4, 4, 5], 'Strong Yes', 'Deep user empathy and excellent synthesis of ambiguous research.', 'Could gain more experience with B2B data-heavy interfaces.'),
  ];
}

export function buildOffers(employees: Employee[]): Offer[] {
  const id = (i: number) => employees[i].id;
  return [
    {
      id: 'OFF-001', candidateId: 'CAND-004', requisitionId: 'REQ-002', designation: 'Product Designer', ctcAnnual: 2400000, joiningDate: d(14),
      status: 'Accepted', createdOn: d(-8), expiresOn: d(-1), approvedBy: id(2), approvedAt: iso(-7, 16, 0), sentAt: iso(-6, 10, 0), respondedAt: iso(-2, 12, 30),
      notes: 'Fixed pay ₹20.4 L + joining bonus ₹1 L + ESOPs. Offer accepted by candidate.',
    },
    {
      id: 'OFF-002', candidateId: 'CAND-010', requisitionId: 'REQ-003', designation: 'Enterprise Account Executive', ctcAnnual: 4200000, joiningDate: d(7),
      status: 'Declined', createdOn: d(-14), expiresOn: d(-4), approvedBy: id(2), approvedAt: iso(-13, 12, 0), sentAt: iso(-12, 10, 0), respondedAt: iso(-3, 18, 20),
      notes: 'Candidate accepted a counter-offer from the current employer.',
    },
  ];
}

export function buildCommLogs(employees: Employee[]): CommLog[] {
  return [
    { id: 'COMM-001', candidateIds: ['CAND-014', 'CAND-016'], template: 'Rejection — warm close', subject: 'Thank you for exploring NovaOrbit', sentAt: iso(-2, 11, 0), sentBy: employees[6].id },
    { id: 'COMM-002', candidateIds: ['CAND-008', 'CAND-009', 'CAND-019'], template: 'Application received', subject: 'We have received your application', sentAt: iso(-1, 16, 30), sentBy: employees[6].id },
  ];
}

export { d };
