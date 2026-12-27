import type { Course, Employee, Enrollment, SuccessionPlan } from '../../types';
import { d, iso } from './ctx';

export const courses: Course[] = [
  { id: 'CRS-01', title: 'POSH Awareness & Prevention of Harassment', provider: 'Internal', providerName: 'People & Culture', category: 'Compliance', format: 'E-learning', durationMins: 45, mandatory: true, targetRoles: 'all', departments: 'all', description: 'Understand what constitutes sexual harassment at the workplace, reporting channels, the Internal Committee and your role as an upstander.', skills: ['Workplace Respect', 'POSH Act'], hasCertificate: true, certificateValidityMonths: 12 },
  { id: 'CRS-02', title: 'Information Security Essentials', provider: 'Internal', providerName: 'IT & Security', category: 'Security', format: 'E-learning', durationMins: 60, mandatory: true, targetRoles: 'all', departments: 'all', description: 'Phishing, passwords, device hygiene, data classification and incident reporting — the essentials for every Novan.', skills: ['Information Security', 'Phishing Awareness'], hasCertificate: true, certificateValidityMonths: 12 },
  { id: 'CRS-03', title: 'Code of Conduct & Ethics', provider: 'Internal', providerName: 'Legal & Compliance', category: 'Compliance', format: 'Video', durationMins: 40, mandatory: true, targetRoles: 'all', departments: 'all', description: 'Our shared commitments: integrity, conflicts of interest, gifts, anti-bribery and speaking up.', skills: ['Business Ethics', 'Code of Conduct'], hasCertificate: true, certificateValidityMonths: 24 },
  { id: 'CRS-04', title: 'Data Privacy — GDPR & India DPDP', provider: 'Internal', providerName: 'Legal & Compliance', category: 'Compliance', format: 'E-learning', durationMins: 50, mandatory: true, targetRoles: 'all', departments: 'all', description: 'Handle personal data lawfully: consent, purpose limitation, data subject requests, retention and breach response under GDPR and DPDP Act 2023.', skills: ['Data Privacy', 'GDPR', 'DPDP Act'], hasCertificate: true, certificateValidityMonths: 12 },
  { id: 'CRS-05', title: 'Fire Safety & Emergency Response', provider: 'Internal', providerName: 'Operations', category: 'Safety', format: 'Workshop', durationMins: 30, mandatory: true, targetRoles: 'all', departments: 'all', description: 'Evacuation routes, assembly points, fire extinguisher basics and emergency contacts for each office.', skills: ['Workplace Safety', 'Emergency Response'], hasCertificate: false },
  { id: 'CRS-06', title: 'AI Productivity at Work', provider: 'Internal', providerName: 'NovaOrbit Academy', category: 'Productivity', format: 'Video', durationMins: 55, mandatory: false, targetRoles: 'all', departments: 'all', description: 'Practical, responsible ways to use AI assistants for writing, analysis and planning — without leaking confidential data.', skills: ['Generative AI', 'Prompting', 'Productivity'], hasCertificate: true },
  { id: 'CRS-07', title: 'Advanced React Patterns', provider: 'External', providerName: 'Udemy for Business', category: 'Engineering', format: 'E-learning', durationMins: 240, mandatory: false, targetRoles: ['employee', 'manager'], departments: ['DEPT-ENG', 'DEPT-PROD'], description: 'Composition patterns, server components, state machines and performance profiling in modern React.', skills: ['React', 'TypeScript', 'Performance'], hasCertificate: true, externalUrl: 'https://udemy.com/course/advanced-react-patterns' },
  { id: 'CRS-08', title: 'Consultative Selling for SaaS', provider: 'External', providerName: 'Coursera', category: 'Sales', format: 'E-learning', durationMins: 180, mandatory: false, targetRoles: 'all', departments: ['DEPT-SALES', 'DEPT-CS'], description: 'Discovery, value articulation, multi-threading and negotiation for complex B2B deals.', skills: ['Consultative Selling', 'Negotiation', 'MEDDIC'], hasCertificate: true, externalUrl: 'https://coursera.org/learn/consultative-selling-saas' },
  { id: 'CRS-09', title: 'First-Time Manager Essentials', provider: 'External', providerName: 'LinkedIn Learning', category: 'Leadership', format: 'E-learning', durationMins: 150, mandatory: false, targetRoles: ['manager'], departments: 'all', description: 'Transition from individual contributor to manager: delegation, feedback, coaching and managing former peers.', skills: ['People Leadership', 'Coaching', 'Feedback'], hasCertificate: true, externalUrl: 'https://linkedin.com/learning/first-time-manager-essentials' },
  { id: 'CRS-10', title: 'Design Thinking Fundamentals', provider: 'Internal', providerName: 'Product & Design Guild', category: 'Design', format: 'Workshop', durationMins: 90, mandatory: false, targetRoles: ['employee', 'manager'], departments: ['DEPT-PROD', 'DEPT-ENG'], description: 'Framing problems, divergent ideation, rapid prototyping and testing with real users.', skills: ['Design Thinking', 'Prototyping', 'User Research'], hasCertificate: false },
  { id: 'CRS-11', title: 'Preventing Insider Threats', provider: 'External', providerName: 'KnowBe4', category: 'Security', format: 'E-learning', durationMins: 35, mandatory: false, targetRoles: ['manager'], departments: ['DEPT-ENG', 'DEPT-IT', 'DEPT-FIN'], description: 'Recognise subtle social engineering, data exfiltration risks and how to report suspicious behaviour.', skills: ['Threat Detection', 'Incident Reporting'], hasCertificate: true },
];

export function buildEnrollments(employees: Employee[]): Enrollment[] {
  const list: Enrollment[] = [];
  const active = employees.filter((e) => e.status !== 'Terminated');
  const mandatory = courses.filter((c) => c.mandatory);
  const push = (course: Course, emp: Employee, idx: number, status: Enrollment['status'], progress: number, dueDate: string, extra: Partial<Enrollment> = {}) => {
    list.push({
      id: `ENR-${course.id}-${emp.id}`,
      courseId: course.id,
      employeeId: emp.id,
      status,
      progress,
      dueDate,
      completedAt: status === 'Completed' ? iso(-30 + (idx % 25), 16, 0) : undefined,
      score: status === 'Completed' ? 78 + ((idx + Number(course.id.slice(-2))) % 21) : undefined,
      certificateId: status === 'Completed' && course.hasCertificate ? `CERT-${course.id}-${emp.id}` : undefined,
      ...extra,
    });
  };

  active.forEach((emp, idx) => {
    const empNo = Number(emp.id.slice(-4)) - 1;
    const isArjun = emp.id === 'EMP-0005';
    const isSneha = emp.id === 'EMP-0006';

    mandatory.forEach((course, m) => {
      let status: Enrollment['status'];
      let progress: number;
      let dueDate = d(-3 + m * 2 + (idx % 4));
      if (isArjun) {
        status = 'Completed';
        progress = 100;
      } else if (isSneha) {
        if (m === 0 || m === 2) { status = 'Completed'; progress = 100; }
        else if (m === 1) { status = 'In Progress'; progress = 60; dueDate = d(2); }
        else if (m === 3) { status = 'Overdue'; progress = 20; dueDate = d(-4); }
        else { status = 'Assigned'; progress = 0; dueDate = d(5); }
      } else {
        const v = (empNo + m * 2) % 10;
        if (v < 5) { status = 'Completed'; progress = 100; dueDate = d(-15 + m); }
        else if (v < 8) { status = 'In Progress'; progress = 20 + ((empNo * 7 + m * 13) % 60); dueDate = d(1 + m * 2); }
        else { status = dueDate < d(0) ? 'Overdue' : 'Assigned'; progress = 0; }
      }
      push(course, emp, empNo, status, progress, dueDate);
    });

    // Optional / role-based assignments
    if (!isSneha && (empNo % 2 === 0 || isArjun)) {
      push(courses.find((c) => c.id === 'CRS-06')!, emp, empNo, isArjun ? 'Completed' : empNo % 4 === 0 ? 'Completed' : 'Assigned', isArjun ? 100 : empNo % 4 === 0 ? 100 : 0, d(18));
    }
    if (emp.departmentId === 'DEPT-ENG' && ['EMP-0005', 'EMP-0020', 'EMP-0022', 'EMP-0024', 'EMP-0026', 'EMP-0028', 'EMP-0031'].includes(emp.id)) {
      const v = (empNo + 3) % 5;
      push(courses.find((c) => c.id === 'CRS-07')!, emp, empNo, v < 2 ? 'Completed' : v < 4 ? 'In Progress' : 'Assigned', v < 2 ? 100 : v === 2 ? 55 : v === 3 ? 25 : 0, d(20));
    }
    if (['DEPT-SALES', 'DEPT-CS'].includes(emp.departmentId) && empNo % 3 === 0) {
      push(courses.find((c) => c.id === 'CRS-08')!, emp, empNo, empNo % 6 === 0 ? 'Completed' : empNo % 6 === 3 ? 'In Progress' : 'Assigned', empNo % 6 === 0 ? 100 : empNo % 6 === 3 ? 40 : 0, d(25));
    }
    if ((emp.isManager || (emp.designation.includes('Manager') || emp.designation.includes('Lead'))) && !isArjun && empNo % 2 === 0) {
      push(courses.find((c) => c.id === 'CRS-09')!, emp, empNo, empNo % 4 === 0 ? 'Completed' : 'Assigned', empNo % 4 === 0 ? 100 : 0, d(30));
    }
    if (isArjun) {
      const c = courses.find((x) => x.id === 'CRS-09')!;
      list.push({ id: `ENR-${c.id}-${emp.id}`, courseId: c.id, employeeId: emp.id, status: 'In Progress', progress: 55, dueDate: d(22) });
    }
    if (emp.departmentId === 'DEPT-PROD' && !isSneha && ['EMP-0033', 'EMP-0035', 'EMP-0037', 'EMP-0039'].includes(emp.id)) {
      const c = courses.find((x) => x.id === 'CRS-10')!;
      const v = empNo % 3;
      push(c, emp, empNo, v === 0 ? 'Completed' : v === 1 ? 'In Progress' : 'Assigned', v === 0 ? 100 : v === 1 ? 50 : 0, d(15));
    }
    if (emp.departmentId === 'DEPT-IT' && emp.id === 'EMP-0002') {
      const c = courses.find((x) => x.id === 'CRS-11')!;
      push(c, emp, empNo, 'Completed', 100, d(-10));
    }
  });

  return list;
}

export function buildSuccessionPlans(employees: Employee[]): SuccessionPlan[] {
  const id = (i: number) => employees[i].id;
  return [
    { id: 'SUC-001', roleTitle: 'Chief Technology Officer', incumbentId: id(8), readyNowIds: [id(4)], readyLaterIds: [id(19), id(21)], notes: 'Arjun is ready for a broader technology leadership role within 12 months. Build exposure to board reporting.' },
    { id: 'SUC-002', roleTitle: 'VP Product', incumbentId: id(9), readyNowIds: [id(33)], readyLaterIds: [id(32)], notes: 'Rakesh has led the platform roadmap and pricing workstream. Ishita should own a multi-squad initiative next.' },
    { id: 'SUC-003', roleTitle: 'Regional Sales Manager — West', incumbentId: id(38), readyNowIds: [id(39)], readyLaterIds: [id(42)], notes: 'Riya is consistently above quota and coaches peers informally. Exposure to team forecasting is the next step.' },
    { id: 'SUC-004', roleTitle: 'HR Lead', incumbentId: id(2), readyNowIds: [], readyLaterIds: [id(18), id(14)], notes: 'No ready-now successor. Accelerate Aisha’s HRBP exposure and Ritu’s HR operations ownership.' },
  ];
}
