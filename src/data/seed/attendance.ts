import type {
  AttendanceRecord,
  Employee,
  Holiday,
  LeaveRequest,
  RegularizationRequest,
  RosterEntry,
  Shift,
  ShiftSwapRequest,
  TimesheetEntry,
} from '../../types';
import { addDays, hoursBetween, startOfWeek } from '../../lib/utils';
import { YEAR, chance, d, int, iso, rng, t } from './ctx';
import { approvedLeaveOn } from './leave';

export const shifts: Shift[] = [
  { id: 'SHIFT-GEN', name: 'General Shift', startTime: '09:30', endTime: '18:30', graceMinutes: 15, weeklyOff: ['Saturday', 'Sunday'], color: '#4f46e5' },
  { id: 'SHIFT-MORN', name: 'Morning Shift', startTime: '08:00', endTime: '17:00', graceMinutes: 15, weeklyOff: ['Sunday', 'Wednesday'], color: '#0ea5e9' },
  { id: 'SHIFT-EVE', name: 'Evening Shift', startTime: '14:00', endTime: '23:00', graceMinutes: 15, weeklyOff: ['Saturday', 'Sunday'], color: '#f59e0b' },
  { id: 'SHIFT-NIGHT', name: 'Night Shift', startTime: '22:00', endTime: '07:00', graceMinutes: 20, weeklyOff: ['Saturday', 'Sunday'], color: '#64748b' },
];

function mkHolidays(year: number): Holiday[] {
  const special: Record<number, Record<string, string>> = {
    2026: { diwali: '2026-11-08', holi: '2026-03-04', goodFriday: '2026-04-03', eid: '2026-03-21', guruNanak: '2026-11-24' },
    2027: { diwali: '2027-10-29', holi: '2027-03-22', goodFriday: '2027-03-26', eid: '2027-03-10', guruNanak: '2027-11-14' },
  };
  const s = special[year] || special[2026];
  const swapYear = (isoDate: string) => `${year}${isoDate.slice(4)}`;
  return [
    { id: `HOL-${year}-01`, name: 'New Year’s Day', date: `${year}-01-01`, type: 'Company', locations: 'all', year },
    { id: `HOL-${year}-02`, name: 'Republic Day', date: `${year}-01-26`, type: 'National', locations: 'all', year },
    { id: `HOL-${year}-03`, name: 'Holi', date: s.holi, type: 'National', locations: 'all', year },
    { id: `HOL-${year}-04`, name: 'Good Friday', date: s.goodFriday, type: 'Optional', locations: 'all', year },
    { id: `HOL-${year}-05`, name: 'Eid-ul-Fitr', date: s.eid, type: 'Optional', locations: 'all', year },
    { id: `HOL-${year}-06`, name: 'Maharashtra Day', date: swapYear('2026-05-01'), type: 'Regional', locations: ['LOC-MUM', 'LOC-PUNE'], year },
    { id: `HOL-${year}-07`, name: 'NovaOrbit Foundation Day', date: swapYear('2026-06-19'), type: 'Company', locations: 'all', year },
    { id: `HOL-${year}-08`, name: 'Independence Day', date: `${year}-08-15`, type: 'National', locations: 'all', year },
    { id: `HOL-${year}-09`, name: 'Gandhi Jayanti', date: `${year}-10-02`, type: 'National', locations: 'all', year },
    { id: `HOL-${year}-10`, name: 'Diwali', date: s.diwali, type: 'National', locations: 'all', year },
    { id: `HOL-${year}-11`, name: 'Guru Nanak Jayanti', date: s.guruNanak, type: 'Optional', locations: 'all', year },
    { id: `HOL-${year}-12`, name: 'Christmas Day', date: `${year}-12-25`, type: 'National', locations: 'all', year },
  ];
}

export const holidays: Holiday[] = [...mkHolidays(YEAR), ...mkHolidays(YEAR + 1)];

const shiftById = (id: string) => shifts.find((s) => s.id === id) || shifts[0];

function toMins(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}
function fromMins(mins: number) {
  const norm = ((mins % 1440) + 1440) % 1440;
  return `${String(Math.floor(norm / 60)).padStart(2, '0')}:${String(norm % 60).padStart(2, '0')}`;
}

export function buildAttendance(employees: Employee[], leaveRequests: LeaveRequest[]) {
  const attendance: AttendanceRecord[] = [];
  const holidaySet = new Set(holidays.map((h) => h.date));
  const today = d(0);

  for (const employee of employees) {
    if (employee.status === 'Terminated') continue;
    const shift = shiftById(employee.shiftId);
    const startMins = toMins(shift.startTime);
    const endMins = toMins(shift.endTime) < startMins ? toMins(shift.endTime) + 1440 : toMins(shift.endTime);

    for (let off = -34; off <= 0; off++) {
      const date = d(off);
      const dow = new Date(date + 'T00:00:00').getDay();
      if (dow === 0 && off !== 0) continue;
      if (off === 0 && employee.id === 'EMP-0006') continue; // Sneha clocks in from the app.

      const id = `ATT-${employee.id}-${date}`;
      if (holidaySet.has(date)) {
        attendance.push({ id, employeeId: employee.id, date, punchIn: null, punchOut: null, source: 'Web', status: 'Holiday', workHours: 0, overtimeMins: 0, flags: [] });
        continue;
      }
      if (approvedLeaveOn(leaveRequests, employee.id, date)) {
        attendance.push({ id, employeeId: employee.id, date, punchIn: null, punchOut: null, source: 'Web', status: 'On Leave', workHours: 0, overtimeMins: 0, flags: [] });
        continue;
      }

      const roll = rng();
      if (roll < 0.035) {
        attendance.push({ id, employeeId: employee.id, date, punchIn: null, punchOut: null, source: 'Biometric', status: 'Absent', workHours: 0, overtimeMins: 0, flags: [] });
        continue;
      }
      const isRemote = roll >= 0.035 && roll < 0.12;
      const arriveMins = startMins + int(-16, 36);
      const punchIn = fromMins(arriveMins);
      const flags: AttendanceRecord['flags'] = [];
      if (arriveMins > startMins + shift.graceMinutes) flags.push('Late');

      if (off === 0) {
        attendance.push({
          id,
          employeeId: employee.id,
          date,
          punchIn,
          punchOut: null,
          source: isRemote ? 'Web' : chance(0.7) ? 'Biometric' : 'Mobile',
          status: isRemote ? 'Remote' : 'Present',
          workHours: 0,
          overtimeMins: 0,
          flags,
        });
        continue;
      }

      let leaveMins = int(-38, 58);
      if (chance(0.04)) {
        leaveMins = -int(30, 75);
        flags.push('Early Exit');
      }
      const punchOut = fromMins(endMins + leaveMins);
      let workHours = Math.max(0, Math.round((hoursBetween(punchIn, punchOut) - 1) * 100) / 100);
      let overtimeMins = 0;
      if (workHours > 8.5) {
        overtimeMins = Math.round((workHours - 8.5) * 60);
        if (overtimeMins >= 15) flags.push('Overtime');
        else overtimeMins = 0;
      }
      attendance.push({
        id,
        employeeId: employee.id,
        date,
        punchIn,
        punchOut,
        source: isRemote ? 'Web' : chance(0.68) ? 'Biometric' : chance(0.6) ? 'Web' : 'Mobile',
        status: isRemote ? 'Remote' : 'Present',
        workHours,
        overtimeMins,
        flags,
      });
    }
  }

  return attendance;
}

export function buildRegularizations(employees: Employee[], attendance: AttendanceRecord[]) {
  const e = (i: number) => employees[i];
  const requests: RegularizationRequest[] = [
    { id: 'REG-001', employeeId: e(19).id, date: d(-4), requestedIn: '09:30', requestedOut: '18:30', reason: 'Forgot to punch out after the late release call.', status: 'Pending', managerId: e(19).managerId!, createdAt: iso(-3, 10, 5) },
    { id: 'REG-002', employeeId: e(26).id, date: d(-2), requestedIn: '09:35', requestedOut: '18:45', reason: 'Biometric device did not capture my thumb impression.', status: 'Pending', managerId: e(26).managerId!, createdAt: iso(-1, 18, 40) },
    { id: 'REG-003', employeeId: e(21).id, date: d(-7), requestedIn: '10:00', requestedOut: '19:00', reason: 'Customer escalation call ran late; worked from the Mumbai office.', status: 'Approved', managerId: e(21).managerId!, reviewedBy: 'Arjun Mehta', createdAt: iso(-6, 9, 30) },
    { id: 'REG-004', employeeId: e(5).id, date: d(-10), requestedIn: '09:30', requestedOut: '18:30', reason: 'VPN outage prevented the punch-out request from syncing.', status: 'Approved', managerId: e(5).managerId!, reviewedBy: 'Nikhil Verma', createdAt: iso(-9, 10, 15) },
  ];

  for (const reg of requests) {
    if (reg.status !== 'Approved') continue;
    const rec = attendance.find((a) => a.employeeId === reg.employeeId && a.date === reg.date);
    const workHours = Math.max(0, Math.round((hoursBetween(reg.requestedIn, reg.requestedOut) - 1) * 100) / 100);
    if (rec) {
      rec.punchIn = reg.requestedIn;
      rec.punchOut = reg.requestedOut;
      rec.status = 'Regularized';
      rec.workHours = workHours;
      rec.overtimeMins = workHours > 8.5 ? Math.round((workHours - 8.5) * 60) : 0;
      rec.flags = rec.overtimeMins ? ['Overtime'] : [];
      rec.note = `Regularized via ${reg.id}`;
    } else {
      attendance.push({ id: `ATT-${reg.employeeId}-${reg.date}`, employeeId: reg.employeeId, date: reg.date, punchIn: reg.requestedIn, punchOut: reg.requestedOut, source: 'Web', status: 'Regularized', workHours, overtimeMins: 0, flags: [], note: `Regularized via ${reg.id}` });
    }
  }
  return requests;
}

const shiftLabel: Record<string, RosterEntry['days'][number]> = {
  'SHIFT-GEN': 'General',
  'SHIFT-MORN': 'Morning',
  'SHIFT-EVE': 'Evening',
  'SHIFT-NIGHT': 'Night',
};

export function buildRosters(employees: Employee[]) {
  const rosters: RosterEntry[] = [];
  const week0 = startOfWeek(d(0));
  const week1 = addDays(week0, 7);
  for (const employee of employees) {
    if (employee.status === 'Terminated') continue;
    const label = shiftLabel[employee.shiftId] || 'General';
    for (const weekStart of [week0, week1]) {
      const days = Array.from({ length: 7 }, (_, idx) => {
        if (label === 'Morning') return idx === 0 || idx === 3 ? 'Off' : label;
        return idx === 5 || idx === 6 ? 'Off' : label;
      });
      rosters.push({ id: `ROS-${employee.id}-${weekStart}`, employeeId: employee.id, weekStart, shiftId: employee.shiftId, days: days as RosterEntry['days'] });
    }
  }

  const swaps: ShiftSwapRequest[] = [
    { id: 'SWAP-001', requesterId: employees[22].id, partnerId: employees[23].id, date: d(4), fromShiftId: 'SHIFT-GEN', toShiftId: 'SHIFT-EVE', reason: 'Medical appointment in the morning; will cover the evening release window.', status: 'Pending', createdAt: iso(-1, 12, 20) },
    { id: 'SWAP-002', requesterId: employees[25].id, partnerId: employees[22].id, date: d(8), fromShiftId: 'SHIFT-GEN', toShiftId: 'SHIFT-GEN', reason: 'Family function out of town.', status: 'Pending', createdAt: iso(0, 9, 5) },
    { id: 'SWAP-003', requesterId: employees[26].id, partnerId: employees[24].id, date: d(-6), fromShiftId: 'SHIFT-GEN', toShiftId: 'SHIFT-GEN', reason: 'Half-day bank work.', status: 'Approved', createdAt: iso(-9, 15, 10) },
  ];
  return { rosters, swaps };
}

export function buildTimesheets(employees: Employee[]) {
  const e = (i: number) => employees[i];
  const weeks = [startOfWeek(d(-14)), startOfWeek(d(-7)), startOfWeek(d(0))];
  const projectByDept: Record<string, string[]> = {
    'DEPT-ENG': ['Nova Platform', 'Atlas API v2', 'Mobile App 2.0', 'Billing Migration'],
    'DEPT-IT': ['Internal Tools', 'Security Hardening', 'IT Service Desk'],
    'DEPT-PROD': ['Design System v2', 'Activation Redesign', 'AI Insights', 'Mobile App 2.0'],
  };
  const taskByProject: Record<string, string[]> = {
    'Nova Platform': ['API development', 'Sprint features', 'Bug fixes', 'Code reviews'],
    'Atlas API v2': ['Schema design', 'Endpoint build', 'Integration tests', 'Documentation'],
    'Mobile App 2.0': ['Screen flows', 'Component build', 'QA fixes', 'Release prep'],
    'Billing Migration': ['Usage metering', 'Invoice logic', 'Data backfill', 'Testing'],
    'Design System v2': ['Component library', 'Tokens', 'Accessibility audit', 'Documentation'],
    'Activation Redesign': ['User flows', 'Prototype', 'Usability tests', 'Handoff'],
    'AI Insights': ['Discovery', 'Prompt flows', 'Dashboard design', 'Review'],
    'Internal Tools': ['Helpdesk automation', 'Asset tracking', 'Access reviews'],
    'Security Hardening': ['SIEM rules', 'Vulnerability triage', 'Patch rollout'],
    'IT Service Desk': ['Ticket triage', 'Onboarding setup', 'Device imaging'],
  };
  const indices = [4, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 12, 13, 5, 32, 33, 34, 35, 36, 37, 15];
  const timesheets: TimesheetEntry[] = [];
  let n = 0;
  for (const idx of indices) {
    const employee = e(idx);
    for (const [wIdx, weekStart] of weeks.entries()) {
      const projects = projectByDept[employee.departmentId] || ['Internal Tools'];
      const project = projects[(idx + wIdx) % projects.length];
      const tasks = taskByProject[project] || ['Project work'];
      n++;
      const hours = [8, 8, 8, 8, 8].map((h, k) => (wIdx === 2 && k > 2 ? 0 : Math.max(0, h - ((idx + k + wIdx) % 5 === 0 ? 1 : 0))));
      const current = wIdx === 2;
      const status: TimesheetEntry['status'] = current ? (employee.managerId === e(4).id ? 'Submitted' : 'Draft') : 'Approved';
      timesheets.push({
        id: `TS-${employee.id}-${weekStart}`,
        employeeId: employee.id,
        weekStart,
        project,
        task: tasks[(idx + wIdx) % tasks.length],
        mon: hours[0],
        tue: hours[1],
        wed: hours[2],
        thu: hours[3],
        fri: hours[4],
        status,
        managerId: employee.managerId,
        note: current ? (status === 'Submitted' ? 'Weekly update submitted for approval.' : undefined) : 'Approved by manager.',
      });
    }
  }
  return timesheets;
}

export { t, iso };
