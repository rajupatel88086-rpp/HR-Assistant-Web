import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as XLSX from 'xlsx';
import {
  BadgeCheck, Building2, Download, FileSpreadsheet, FileText, Grid2X2, List, Mail, MapPin, Pencil, Phone, Plus, Search, Upload, UserPlus, Users,
} from 'lucide-react';
import { useAppStore } from '../store';
import type { Employee, EmployeeStatus, Role } from '../types';
import { Avatar, Badge, Button, Card, Drawer, EmptyState, Field, InfoBanner, Input, KeyValue, Modal, PageHeader, SearchInput, Select, StatCard, TableEmpty, Tabs, Textarea, statusTone, toast } from '../components/ui';
import { ROLE_LABELS, canViewBank, canViewSalary } from '../lib/permissions';
import { downloadText, exportCSV, exportXLSX, sampleCSVHeaders } from '../lib/exports';
import type { AddEmployeeInput } from '../store/peopleSlice';
import { cn, fmtDate, fullName, inr, maskAccount, tenureYears, todayISO } from '../lib/utils';

const STATUSES: EmployeeStatus[] = ['Active', 'On Leave', 'Probation', 'Notice Period', 'Terminated', 'Rehired'];

interface FormState {
  firstName: string; lastName: string; email: string; phone: string; gender: 'Male' | 'Female' | 'Other'; dob: string; departmentId: string; designation: string;
  locationId: string; managerId: string; employmentType: Employee['employmentType']; workMode: Employee['workMode']; joinDate: string; ctcAnnual: string;
  status: EmployeeStatus; role: Role | 'none'; skills: string;
}

const emptyForm = (deptId: string, locId: string): FormState => ({
  firstName: '', lastName: '', email: '', phone: '', gender: 'Female', dob: '1995-01-01', departmentId: deptId, designation: '', locationId: locId, managerId: '',
  employmentType: 'Full-time', workMode: 'Office', joinDate: todayISO(), ctcAnnual: '1200000', status: 'Probation', role: 'employee', skills: '',
});

export default function Employees() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const employees = useAppStore((s) => s.employees);
  const departments = useAppStore((s) => s.departments);
  const locations = useAppStore((s) => s.locations);
  const accounts = useAppStore((s) => s.accounts);
  const documents = useAppStore((s) => s.documents);
  const salaryRevisions = useAppStore((s) => s.salaryRevisions);
  const profileRequests = useAppStore((s) => s.profileRequests);
  const session = useAppStore((s) => s.session);
  const settings = useAppStore((s) => s.settings);
  const addEmployee = useAppStore((s) => s.addEmployee);
  const updateEmployee = useAppStore((s) => s.updateEmployee);
  const bulkAddEmployees = useAppStore((s) => s.bulkAddEmployees);
  const reviewProfileRequest = useAppStore((s) => s.reviewProfileRequest);
  const account = accounts.find((a) => a.id === session?.accountId);
  const role = account?.role || 'employee';
  const canManage = ['super_admin', 'hr_admin'].includes(role);
  const isHr = canManage;

  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('all');
  const [loc, setLoc] = useState('all');
  const [status, setStatus] = useState('all');
  const [view, setView] = useState<'table' | 'grid'>('table');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState('overview');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm(departments[0]?.id || '', locations[0]?.id || ''));
  const [formError, setFormError] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<{ raw: Record<string, unknown>; mapped?: AddEmployeeInput; errors: string[] }[]>([]);
  const [importFileName, setImportFileName] = useState('');

  useEffect(() => {
    const focus = params.get('focus');
    if (focus) {
      setSelectedId(focus);
      setDrawerTab('overview');
    }
    if (params.get('new') === '1' && canManage) openAdd();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closeDrawer = () => {
    setSelectedId(null);
    if (params.has('focus')) {
      params.delete('focus');
      setParams(params, { replace: true });
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees
      .filter((e) => (dept === 'all' || e.departmentId === dept) && (loc === 'all' || e.locationId === loc) && (status === 'all' || e.status === status))
      .filter((e) => !q || `${e.firstName} ${e.lastName} ${e.email} ${e.id} ${e.designation} ${e.phone}`.toLowerCase().includes(q))
      .sort((a, b) => fullName(a).localeCompare(fullName(b)));
  }, [employees, search, dept, loc, status]);

  const selected = employees.find((e) => e.id === selectedId) || null;
  const active = employees.filter((e) => e.status !== 'Terminated');
  const pendingRequests = profileRequests.filter((r) => r.status === 'Pending');

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm(departments[0]?.id || '', locations[0]?.id || ''));
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (e: Employee) => {
    setEditingId(e.id);
    setForm({
      firstName: e.firstName, lastName: e.lastName, email: e.email, phone: e.phone, gender: e.gender, dob: e.dob, departmentId: e.departmentId, designation: e.designation,
      locationId: e.locationId, managerId: e.managerId || '', employmentType: e.employmentType, workMode: e.workMode, joinDate: e.joinDate, ctcAnnual: String(e.ctcAnnual), status: e.status, role: 'none', skills: e.skills.join(', '),
    });
    setFormError('');
    setFormOpen(true);
  };

  const saveForm = async () => {
    setFormError('');
    if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim() || !form.designation.trim()) {
      setFormError('First name, last name, email and designation are required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setFormError('Enter a valid work email address.');
      return;
    }
    if (!Number.isFinite(Number(form.ctcAnnual)) || Number(form.ctcAnnual) <= 0) {
      setFormError('Enter a valid annual CTC.');
      return;
    }
    if (editingId) {
      updateEmployee(editingId, {
        firstName: form.firstName.trim(), lastName: form.lastName.trim(), email: form.email.trim().toLowerCase(), phone: form.phone, gender: form.gender, dob: form.dob,
        departmentId: form.departmentId, designation: form.designation.trim(), locationId: form.locationId, managerId: form.managerId || null, employmentType: form.employmentType,
        workMode: form.workMode, joinDate: form.joinDate, ctcAnnual: Number(form.ctcAnnual), status: form.status, skills: form.skills.split(',').map((s) => s.trim()).filter(Boolean),
        costCenterId: departments.find((d) => d.id === form.departmentId)?.costCenter,
      });
      toast('Employee record updated.', 'success');
      setFormOpen(false);
      return;
    }
    const res = await addEmployee({
      firstName: form.firstName.trim(), lastName: form.lastName.trim(), email: form.email.trim(), phone: form.phone, gender: form.gender, dob: form.dob, departmentId: form.departmentId,
      designation: form.designation.trim(), locationId: form.locationId, managerId: form.managerId || null, employmentType: form.employmentType, workMode: form.workMode, joinDate: form.joinDate,
      ctcAnnual: Number(form.ctcAnnual), status: form.status, role: form.role, skills: form.skills.split(',').map((s) => s.trim()).filter(Boolean), shiftId: ['DEPT-CS', 'DEPT-OPS'].includes(form.departmentId) ? 'SHIFT-MORN' : 'SHIFT-GEN',
    });
    if (!res.ok) {
      setFormError(res.message || 'Could not add employee.');
      return;
    }
    const pinNote = res.pin ? ` One-time login PIN: ${res.pin}. Share it securely; it will not be shown again.` : '';
    toast(`Employee ${form.firstName} ${form.lastName} added (${res.id})${form.role !== 'none' ? ' with a login account.' : '.'}${pinNote}`, 'success');
    setFormOpen(false);
  };

  const exportDirectory = (type: 'csv' | 'xlsx' | 'pdf') => {
    const headers = ['Employee ID', 'Name', 'Email', 'Phone', 'Department', 'Designation', 'Location', 'Manager', 'Status', 'Employment Type', 'Join Date', 'Tenure (yrs)', ...(canViewSalary(role) ? ['Annual CTC (INR)'] : [])];
    const rows = filtered.map((e) => [
      e.id, fullName(e), e.email, e.phone, departments.find((d) => d.id === e.departmentId)?.name || '', e.designation, locations.find((l) => l.id === e.locationId)?.name || '',
      e.managerId ? fullName(employees.find((m) => m.id === e.managerId) || { firstName: '—', lastName: '' }) : '—', e.status, e.employmentType, e.joinDate, tenureYears(e.joinDate).toFixed(1), ...(canViewSalary(role) ? [e.ctcAnnual] : []),
    ]);
    if (type === 'csv') { exportCSV('employee_directory', headers, rows); toast('Directory exported as CSV.', 'success'); }
    else if (type === 'xlsx') { exportXLSX('employee_directory', [{ name: 'Employees', headers, rows }]); toast('Directory exported as XLSX.', 'success'); }
    else {
      import('../lib/exports').then((m) => {
        m.exportTablePDF({ filename: 'employee_directory.pdf', title: 'Employee Directory', subtitle: `${filtered.length} employees · as of ${fmtDate(todayISO())}`, headers, rows, company: settings.companyName });
        toast('Directory PDF generated.', 'success');
      });
    }
  };

  const vCard = (e: Employee) => {
    const content = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${fullName(e)}`, `TITLE:${e.designation}`, `ORG:${settings.companyName}`, `EMAIL;TYPE=WORK:${e.email}`, `TEL;TYPE=CELL:${e.phone}`, `ADR;TYPE=WORK:;;${e.address};${e.city};${e.state};${e.pincode};India`, 'END:VCARD'].join('\n');
    downloadText(`${e.id}_${e.firstName}_${e.lastName}.vcf`, content);
    toast('vCard downloaded.', 'success');
  };

  const downloadTemplate = () => {
    const headers = sampleCSVHeaders();
    exportCSV('employee_import_template', headers, [[
      'Aarav', 'Sample', 'aarav.sample@example.com', '+91 9876543210', 'Male', departments[0]?.name || 'Engineering', 'Software Engineer', locations[0]?.name || 'Bengaluru HQ', '', 'Full-time', 'Office', todayISO(), '1200000', 'Probation',
    ]]);
    toast('Import template downloaded. Use department and location names or IDs.', 'info');
  };

  const onImportFile = async (file: File) => {
    setImportFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      const parsed = json.map((raw) => {
        const errors: string[] = [];
        const str = (key: string) => String(raw[key] ?? raw[key.charAt(0).toUpperCase() + key.slice(1)] ?? '').trim();
        const findDept = (v: string) => departments.find((d) => d.id.toLowerCase() === v.toLowerCase() || d.name.toLowerCase() === v.toLowerCase());
        const findLoc = (v: string) => locations.find((l) => l.id.toLowerCase() === v.toLowerCase() || l.name.toLowerCase() === v.toLowerCase());
        const deptObj = findDept(str('departmentId') || str('department'));
        const locObj = findLoc(str('locationId') || str('location'));
        const firstName = str('firstName'), lastName = str('lastName'), email = str('email'), designation = str('designation');
        let joinDate = str('joinDate');
        if (typeof raw.joinDate === 'number') joinDate = new Date(Math.round((raw.joinDate - 25569) * 86400 * 1000)).toISOString().slice(0, 10);
        if (!firstName) errors.push('firstName missing');
        if (!lastName) errors.push('lastName missing');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('invalid email');
        else if (employees.some((e) => e.email.toLowerCase() === email.toLowerCase())) errors.push('email already exists');
        if (!designation) errors.push('designation missing');
        if (!deptObj) errors.push(`unknown department "${str('departmentId') || str('department')}"`);
        if (!locObj) errors.push(`unknown location "${str('locationId') || str('location')}"`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(joinDate)) errors.push('joinDate must be YYYY-MM-DD');
        const ctc = Number(str('ctcAnnual'));
        if (!Number.isFinite(ctc) || ctc <= 0) errors.push('ctcAnnual must be a positive number');
        const status = str('status') as EmployeeStatus;
        if (status && !STATUSES.includes(status)) errors.push(`invalid status "${status}"`);
        const genderRaw = str('gender');
        const mapped: AddEmployeeInput | undefined = errors.length ? undefined : {
          firstName, lastName, email, phone: str('phone') || '+91 90000 00000', gender: genderRaw === 'Male' ? 'Male' : genderRaw === 'Female' ? 'Female' : 'Other', departmentId: deptObj!.id, designation,
          locationId: locObj!.id, managerId: str('managerId') || null, employmentType: (['Full-time', 'Part-time', 'Contract', 'Intern'].includes(str('employmentType')) ? str('employmentType') : 'Full-time') as Employee['employmentType'],
          workMode: (['Office', 'Hybrid', 'Remote'].includes(str('workMode')) ? str('workMode') : 'Office') as Employee['workMode'], joinDate, ctcAnnual: ctc, status: status || 'Probation', role: 'employee',
        };
        return { raw, mapped, errors };
      });
      setImportRows(parsed);
    } catch {
      setImportRows([{ raw: {}, errors: ['Could not read this file. Upload a CSV or XLSX file with the template columns.'] }]);
    }
  };

  const confirmImport = async () => {
    const valid = importRows.filter((r) => r.mapped && !r.errors.length).map((r) => r.mapped!);
    if (!valid.length) { toast('No valid rows to import.', 'error'); return; }
    const count = await bulkAddEmployees(valid);
    toast(`${count} employee${count === 1 ? '' : 's'} imported successfully. Each got a login with a unique one-time PIN; use Reset PIN if a PIN is lost.`, 'success');
    setImportOpen(false);
    setImportRows([]);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Core HR"
        title="Employee directory"
        subtitle="One trusted record for every person — personal details, job information, documents and history. Sensitive fields follow role-based, field-level security."
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={() => exportDirectory('csv')}>CSV</Button>
            <Button variant="secondary" icon={FileSpreadsheet} onClick={() => exportDirectory('xlsx')}>XLSX</Button>
            {canManage && <Button variant="secondary" icon={Upload} onClick={() => { setImportOpen(true); setImportRows([]); setImportFileName(''); }}>Import</Button>}
            {canManage && <Button icon={Plus} onClick={openAdd}>Add employee</Button>}
          </>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total employees" value={employees.length} icon={Users} hint={`${active.length} active · ${employees.length - active.length} exited`} tone="brand" />
        <StatCard label="On leave today" value={employees.filter((e) => e.status === 'On Leave').length} icon={BadgeCheck} hint="Approved leave currently ongoing" tone="warning" />
        <StatCard label="On probation" value={employees.filter((e) => e.status === 'Probation').length} icon={UserPlus} hint="New joiners in first 6 months" tone="info" />
        <StatCard label="Notice period" value={employees.filter((e) => e.status === 'Notice Period').length} icon={Pencil} hint="Active exits in progress" tone="purple" />
      </div>

      {isHr && pendingRequests.length > 0 && (
        <Card className="mb-5 border-amber-200 bg-amber-50/50 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-sm font-bold text-amber-900">{pendingRequests.length} sensitive profile change{pendingRequests.length === 1 ? '' : 's'} awaiting HR verification</p>
              <p className="mt-0.5 text-xs text-amber-800/80">Bank details and identity fields changed by employees need approval before they take effect.</p>
            </div>
          </div>
          <div className="mt-3 space-y-2">
            {pendingRequests.slice(0, 4).map((req) => {
              const emp = employees.find((e) => e.id === req.employeeId);
              return (
                <div key={req.id} className="flex flex-col gap-2 rounded-xl border border-amber-200/70 bg-white px-3 py-2.5 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <Avatar employee={emp} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-ink-800">{emp ? fullName(emp) : req.employeeId} · {Object.keys(req.changes).map((k) => k.replace('bank', 'Bank ').replace(/([A-Z])/g, ' $1')).join(', ')}</p>
                      <p className="truncate text-[11px] text-ink-500">Requested {fmtDate(req.requestedAt)} · new account {req.changes.bankAccount ? maskAccount(req.changes.bankAccount) : '—'} · {req.changes.bankName || ''} {req.changes.bankIfsc || ''}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="xs" onClick={() => { reviewProfileRequest(req.id, 'Approved'); toast('Profile change approved and applied.', 'success'); }}>Approve</Button>
                    <Button size="xs" variant="secondary" onClick={() => { reviewProfileRequest(req.id, 'Rejected'); toast('Profile change rejected.', 'info'); }}>Reject</Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-ink-100 p-4 xl:flex-row xl:items-center">
          <SearchInput value={search} onChange={setSearch} placeholder="Search by name, ID, email, designation..." className="flex-1 xl:max-w-sm" />
          <div className="flex flex-wrap items-center gap-2">
            <Select value={dept} onChange={(e) => setDept(e.target.value)} className="h-10 w-auto min-w-[150px] py-0 text-xs">
              <option value="all">All departments</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
            <Select value={loc} onChange={(e) => setLoc(e.target.value)} className="h-10 w-auto min-w-[140px] py-0 text-xs">
              <option value="all">All locations</option>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-auto min-w-[130px] py-0 text-xs">
              <option value="all">All statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
            <div className="ml-auto flex rounded-xl border border-ink-200 p-0.5">
              <button onClick={() => setView('table')} className={cn('rounded-lg p-2 transition', view === 'table' ? 'bg-ink-900 text-white' : 'text-ink-500 hover:bg-ink-100')} aria-label="Table view"><List className="h-4 w-4" /></button>
              <button onClick={() => setView('grid')} className={cn('rounded-lg p-2 transition', view === 'grid' ? 'bg-ink-900 text-white' : 'text-ink-500 hover:bg-ink-100')} aria-label="Card view"><Grid2X2 className="h-4 w-4" /></button>
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon={Search} title="No employees match these filters" description="Try a different search term, department, location or status." action={<Button variant="secondary" size="sm" onClick={() => { setSearch(''); setDept('all'); setLoc('all'); setStatus('all'); }}>Reset filters</Button>} />
        ) : view === 'table' ? (
          <div className="overflow-x-auto">
            <table className="table-base min-w-[980px]">
              <thead>
                <tr><th>Employee</th><th>Job</th><th>Location</th><th>Manager</th><th>Status</th><th>Joined</th><th className="text-right">Actions</th></tr>
              </thead>
              <tbody>
                {filtered.map((e) => {
                  const deptObj = departments.find((d) => d.id === e.departmentId);
                  const locObj = locations.find((l) => l.id === e.locationId);
                  const mgr = employees.find((m) => m.id === e.managerId);
                  return (
                    <tr key={e.id} className="cursor-pointer" onClick={() => { setSelectedId(e.id); setDrawerTab('overview'); }}>
                      <td>
                        <div className="flex items-center gap-3">
                          <Avatar employee={e} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink-900">{fullName(e)}</p>
                            <p className="truncate text-[11px] text-ink-500">{e.id} · {e.email}</p>
                          </div>
                        </div>
                      </td>
                      <td><p className="text-xs font-semibold text-ink-800">{e.designation}</p><p className="text-[11px] text-ink-500">{deptObj?.name || '—'}</p></td>
                      <td><p className="text-xs text-ink-700">{locObj?.name || '—'}</p><p className="text-[11px] text-ink-500">{e.workMode}</p></td>
                      <td className="text-xs text-ink-600">{mgr ? `${mgr.firstName} ${mgr.lastName}` : '—'}</td>
                      <td><Badge tone={statusTone(e.status)} dot>{e.status}</Badge></td>
                      <td className="whitespace-nowrap text-xs text-ink-500">{fmtDate(e.joinDate)}</td>
                      <td className="text-right" onClick={(ev) => ev.stopPropagation()}>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="xs" onClick={() => vCard(e)} title="Download vCard">vCard</Button>
                          <Button variant="secondary" size="xs" onClick={() => { setSelectedId(e.id); setDrawerTab('overview'); }}>View</Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((e) => {
              const deptObj = departments.find((d) => d.id === e.departmentId);
              return (
                <button key={e.id} onClick={() => { setSelectedId(e.id); setDrawerTab('overview'); }} className="rounded-2xl border border-ink-200/80 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md">
                  <div className="flex items-start gap-3">
                    <Avatar employee={e} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-ink-900">{fullName(e)}</p>
                      <p className="truncate text-xs text-ink-500">{e.designation} · {deptObj?.name}</p>
                    </div>
                    <Badge tone={statusTone(e.status)}>{e.status}</Badge>
                  </div>
                  <div className="mt-3.5 space-y-1.5 text-[11px] text-ink-500">
                    <p className="flex items-center gap-1.5 truncate"><Mail className="h-3.5 w-3.5" /> {e.email}</p>
                    <p className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> {locations.find((l) => l.id === e.locationId)?.name} · {e.id}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
        <div className="flex items-center justify-between border-t border-ink-100 bg-ink-50/40 px-4 py-2.5 text-[11px] text-ink-500">
          <span>Showing {filtered.length} of {employees.length} employees</span>
          <span className="hidden sm:inline">Click a row to open the full employee profile</span>
        </div>
      </Card>

      {/* Employee drawer */}
      <Drawer
        open={!!selected}
        onClose={closeDrawer}
        size="lg"
        title={selected ? fullName(selected) : ''}
        subtitle={selected ? `${selected.designation} · ${selected.id}` : ''}
        footer={selected && (
          <>
            <Button variant="secondary" size="sm" icon={Download} onClick={() => vCard(selected)}>vCard</Button>
            {canManage && <Button variant="secondary" size="sm" icon={Pencil} onClick={() => openEdit(selected)}>Edit record</Button>}
            <Button size="sm" onClick={closeDrawer}>Done</Button>
          </>
        )}
      >
        {selected && (() => {
          const deptObj = departments.find((d) => d.id === selected.departmentId);
          const locObj = locations.find((l) => l.id === selected.locationId);
          const mgr = employees.find((m) => m.id === selected.managerId);
          const docs = documents.filter((d) => d.employeeId === selected.id);
          const revs = salaryRevisions.filter((r) => r.employeeId === selected.id);
          const empAccount = accounts.find((a) => a.employeeId === selected.id);
          const isSelf = account?.employeeId === selected.id;
          const showSalary = canViewSalary(role) || isSelf;
          const showBank = canViewBank(role) || isSelf;
          return (
            <div>
              <div className="flex items-start gap-4">
                <Avatar employee={selected} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-xl font-bold text-ink-900">{fullName(selected)}</h3>
                    <Badge tone={statusTone(selected.status)} dot>{selected.status}</Badge>
                  </div>
                  <p className="mt-0.5 text-sm text-ink-500">{selected.designation} · {deptObj?.name}</p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500">
                    <span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" /> {selected.email}</span>
                    <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> {selected.phone}</span>
                    <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {locObj?.name}</span>
                  </div>
                </div>
              </div>

              <Tabs
                className="mt-5"
                active={drawerTab}
                onChange={setDrawerTab}
                tabs={[{ id: 'overview', label: 'Overview' }, { id: 'job', label: 'Job & salary' }, { id: 'documents', label: `Documents (${docs.length})` }, { id: 'history', label: 'History' }]}
              />

              {drawerTab === 'overview' && (
                <div className="space-y-6 pt-5">
                  <div>
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-ink-400">Personal information</h4>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
                      <KeyValue label="Employee ID">{selected.id}</KeyValue>
                      <KeyValue label="Date of birth">{fmtDate(selected.dob)}</KeyValue>
                      <KeyValue label="Gender">{selected.gender}</KeyValue>
                      <KeyValue label="Blood group">{selected.bloodGroup}</KeyValue>
                      <KeyValue label="Marital status">{selected.maritalStatus}</KeyValue>
                      <KeyValue label="Nationality">{selected.nationality}</KeyValue>
                      <KeyValue label="Personal email" className="col-span-2"><span className="break-all">{selected.personalEmail}</span></KeyValue>
                      <KeyValue label="PAN">{selected.pan || '—'}</KeyValue>
                    </dl>
                  </div>
                  <div>
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-ink-400">Address & emergency contact</h4>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
                      <KeyValue label="Address" className="col-span-2">{selected.address}, {selected.city}, {selected.state} {selected.pincode}</KeyValue>
                      <KeyValue label="Emergency contact">{selected.emergencyName} <span className="font-normal text-ink-500">({selected.emergencyRelation})</span><br />{selected.emergencyPhone}</KeyValue>
                    </dl>
                  </div>
                  <div>
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-ink-400">Bank details <span className="ml-1 font-medium normal-case tracking-normal text-ink-400">· field-level security</span></h4>
                    {showBank ? (
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
                        <KeyValue label="Bank">{selected.bankName || '—'}</KeyValue>
                        <KeyValue label="Account number">{maskAccount(selected.bankAccount)}</KeyValue>
                        <KeyValue label="IFSC">{selected.bankIfsc || '—'}</KeyValue>
                        <KeyValue label="UAN">{selected.uan || '—'}</KeyValue>
                      </dl>
                    ) : (
                      <div className="rounded-xl border border-dashed border-ink-200 bg-ink-50/60 px-4 py-3 text-xs text-ink-500">Restricted. Only Payroll, HR Admin and Super Admin can view bank details. They are always masked.</div>
                    )}
                  </div>
                  <div>
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-ink-400">Education, certifications & skills</h4>
                    <div className="space-y-2">
                      {selected.education.map((ed, i) => (
                        <div key={i} className="flex items-start gap-2.5 rounded-xl border border-ink-200/70 px-3 py-2.5">
                          <span className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><FileText className="h-3.5 w-3.5" /></span>
                          <div><p className="text-xs font-semibold text-ink-800">{ed.degree}</p><p className="text-[11px] text-ink-500">{ed.institution} · {ed.year}</p></div>
                        </div>
                      ))}
                      {!selected.education.length && <p className="text-xs text-ink-500">No education records added.</p>}
                    </div>
                    {(selected.certifications.length > 0 || selected.skills.length > 0) && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {selected.skills.map((s) => <span key={s} className="rounded-lg bg-ink-100 px-2 py-1 text-[11px] font-medium text-ink-600">{s}</span>)}
                        {selected.certifications.map((c) => <span key={c} className="rounded-lg bg-violet-50 px-2 py-1 text-[11px] font-medium text-violet-700">🏅 {c}</span>)}
                      </div>
                    )}
                  </div>
                  {Object.keys(selected.customFields).length > 0 && (
                    <div>
                      <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-ink-400">Custom fields</h4>
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
                        {Object.entries(selected.customFields).map(([k, v]) => <KeyValue key={k} label={k}>{v}</KeyValue>)}
                      </dl>
                    </div>
                  )}
                </div>
              )}

              {drawerTab === 'job' && (
                <div className="space-y-6 pt-5">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
                    <KeyValue label="Department">{deptObj?.name || '—'}</KeyValue>
                    <KeyValue label="Designation">{selected.designation}</KeyValue>
                    <KeyValue label="Grade">{selected.grade}</KeyValue>
                    <KeyValue label="Employment type">{selected.employmentType}</KeyValue>
                    <KeyValue label="Work mode">{selected.workMode}</KeyValue>
                    <KeyValue label="Reporting manager">{mgr ? fullName(mgr) : '—'}</KeyValue>
                    <KeyValue label="Location">{locObj?.name || '—'}</KeyValue>
                    <KeyValue label="Legal entity">{selected.legalEntityId}</KeyValue>
                    <KeyValue label="Cost center">{selected.costCenterId}</KeyValue>
                    <KeyValue label="Date of joining">{fmtDate(selected.joinDate)}</KeyValue>
                    <KeyValue label="Tenure">{tenureYears(selected.joinDate, selected.exitDate).toFixed(1)} years</KeyValue>
                    <KeyValue label="Shift">{selected.shiftId.replace('SHIFT-', '')}</KeyValue>
                    {selected.exitDate && <KeyValue label="Exit date">{fmtDate(selected.exitDate)}</KeyValue>}
                    {selected.exitReason && <KeyValue label="Exit reason" className="col-span-2">{selected.exitReason}</KeyValue>}
                  </dl>

                  <div>
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-ink-400">Compensation <span className="ml-1 font-medium normal-case tracking-normal text-ink-400">· field-level security</span></h4>
                    {showSalary ? (
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="rounded-xl bg-ink-900 p-4 text-white"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Annual CTC</p><p className="mt-1 font-display text-xl font-bold">{inr(selected.ctcAnnual)}</p></div>
                        <div className="rounded-xl border border-ink-200 p-4"><p className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">Monthly gross</p><p className="mt-1 font-display text-xl font-bold text-ink-900">{inr(selected.ctcAnnual / 12)}</p></div>
                        <div className="rounded-xl border border-ink-200 p-4"><p className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">Grade</p><p className="mt-1 font-display text-xl font-bold text-ink-900">{selected.grade}</p></div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-ink-200 bg-ink-50/60 px-4 py-3 text-xs text-ink-500">Restricted. Salary information is visible only to Payroll, HR Admin and Super Admin, and to the employee themselves.</div>
                    )}
                  </div>

                  <div>
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-ink-400">System access</h4>
                    {empAccount ? (
                      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-ink-200/70 p-3.5">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><BadgeCheck className="h-4 w-4" /></span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-ink-800">{ROLE_LABELS[empAccount.role]} <span className="font-normal text-ink-500">· {empAccount.loginId}</span></p>
                          <p className="text-[11px] text-ink-500">MFA {empAccount.mfaEnabled ? 'enabled' : 'optional'} · {empAccount.active ? 'Active login' : 'Login deactivated'} · last sign-in {empAccount.lastLoginAt ? fmtDate(empAccount.lastLoginAt) : 'never'}</p>
                        </div>
                        <Badge tone={empAccount.active ? 'success' : 'danger'}>{empAccount.active ? 'Enabled' : 'Disabled'}</Badge>
                      </div>
                    ) : <p className="text-xs text-ink-500">This employee does not have a login account yet.</p>}
                  </div>
                </div>
              )}

              {drawerTab === 'documents' && (
                <div className="space-y-3 pt-5">
                  {!docs.length && <EmptyState icon={FileText} title="No documents on file" description="Upload appointment letters, identity proofs and certificates from the Documents module." action={<Button size="sm" variant="secondary" onClick={() => navigate(`/documents?employee=${selected.id}`)}>Open Documents</Button>} />}
                  {docs.map((d) => (
                    <div key={d.id} className="flex items-center gap-3 rounded-xl border border-ink-200/70 p-3.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><FileText className="h-4 w-4" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-ink-800">{d.name} <span className="font-medium text-ink-400">v{d.version}</span> {d.confidential && <Badge tone="pink" className="ml-1">Confidential</Badge>}</p>
                        <p className="mt-0.5 text-[11px] text-ink-500">{d.category} · {d.fileName} · {d.sizeKb} KB</p>
                        {d.expiryDate && <p className={cn('mt-0.5 text-[11px] font-medium', d.expiryDate < todayISO() ? 'text-rose-600' : 'text-amber-600')}>{d.expiryDate < todayISO() ? 'Expired' : 'Expires'} on {fmtDate(d.expiryDate)}</p>}
                      </div>
                      <Badge tone={d.signed ? 'success' : 'neutral'}>{d.signed ? 'E-signed' : 'Unsigned'}</Badge>
                    </div>
                  ))}
                  {!!docs.length && <Button variant="secondary" size="sm" icon={Upload} onClick={() => navigate(`/documents?employee=${selected.id}`)}>Manage documents</Button>}
                </div>
              )}

              {drawerTab === 'history' && (
                <div className="space-y-6 pt-5">
                  <div>
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-ink-400">Employment & salary history</h4>
                    {!revs.length ? <p className="text-xs text-ink-500">No salary revisions recorded yet.</p> : (
                      <div className="space-y-2.5">
                        {revs.map((r) => (
                          <div key={r.id} className="rounded-xl border border-ink-200/70 p-3.5">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-bold text-ink-800">{inr(r.previousCtc)} → {inr(r.newCtc)}</p>
                              <Badge tone="success">+{Math.round(((r.newCtc - r.previousCtc) / r.previousCtc) * 100)}%</Badge>
                            </div>
                            <p className="mt-1 text-[11px] leading-relaxed text-ink-500">Effective {fmtDate(r.effectiveDate)} · {r.reason}</p>
                            <p className="mt-1 text-[10px] text-ink-400">Approved by {r.approvedBy}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-ink-400">Lifecycle milestones</h4>
                    <ol className="relative ml-2 space-y-4 border-l border-ink-200 pl-5">
                      <li><span className="absolute -left-[5px] mt-1 h-2.5 w-2.5 rounded-full bg-brand-500" /><p className="text-xs font-semibold text-ink-800">Joined NovaOrbit</p><p className="text-[11px] text-ink-500">{fmtDate(selected.joinDate)} · {selected.designation}</p></li>
                      {revs.slice().reverse().map((r) => <li key={r.id}><span className="absolute -left-[5px] mt-1 h-2.5 w-2.5 rounded-full bg-emerald-500" /><p className="text-xs font-semibold text-ink-800">Compensation revised</p><p className="text-[11px] text-ink-500">{fmtDate(r.effectiveDate)} · {r.reason}</p></li>)}
                      {selected.exitDate && <li><span className="absolute -left-[5px] mt-1 h-2.5 w-2.5 rounded-full bg-rose-500" /><p className="text-xs font-semibold text-ink-800">{selected.status === 'Notice Period' ? 'Exit announced' : 'Exited'}</p><p className="text-[11px] text-ink-500">{fmtDate(selected.exitDate)} · {selected.exitReason}</p></li>}
                    </ol>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </Drawer>

      {/* Add/Edit modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? 'Edit employee record' : 'Add employee'}
        description={editingId ? 'Update job, personal and compensation details. Changes are audit-logged.' : 'Create an employee record. Optionally create a login account with a role; the initial demo PIN is 1982.'}
        size="xl"
        footer={<><Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button><Button onClick={saveForm}>{editingId ? 'Save changes' : 'Add employee'}</Button></>}
      >
        {formError && <InfoBanner tone="danger" title="Please check the form">{formError}</InfoBanner>}
        <div className="mt-1 grid gap-4 sm:grid-cols-2">
          <Field label="First name" required><Input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} placeholder="e.g. Ananya" /></Field>
          <Field label="Last name" required><Input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} placeholder="e.g. Sharma" /></Field>
          <Field label="Work email" required><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@novaorbit.in" /></Field>
          <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98xxxxxx" /></Field>
          <Field label="Date of birth"><Input type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} /></Field>
          <Field label="Gender"><Select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as FormState['gender'] })}><option>Female</option><option>Male</option><option>Other</option></Select></Field>
          <Field label="Department" required><Select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
          <Field label="Designation" required><Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="e.g. Product Manager" /></Field>
          <Field label="Location" required><Select value={form.locationId} onChange={(e) => setForm({ ...form, locationId: e.target.value })}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>
          <Field label="Reporting manager"><Select value={form.managerId} onChange={(e) => setForm({ ...form, managerId: e.target.value })}><option value="">No manager (leadership)</option>{employees.filter((e) => e.status !== 'Terminated' && e.id !== editingId).map((e) => <option key={e.id} value={e.id}>{fullName(e)} — {e.designation}</option>)}</Select></Field>
          <Field label="Employment type"><Select value={form.employmentType} onChange={(e) => setForm({ ...form, employmentType: e.target.value as FormState['employmentType'] })}>{['Full-time', 'Part-time', 'Contract', 'Intern'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
          <Field label="Work mode"><Select value={form.workMode} onChange={(e) => setForm({ ...form, workMode: e.target.value as FormState['workMode'] })}>{['Office', 'Hybrid', 'Remote'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
          <Field label="Date of joining" required><Input type="date" value={form.joinDate} onChange={(e) => setForm({ ...form, joinDate: e.target.value })} /></Field>
          <Field label="Annual CTC (₹)" required hint="Used to build the salary structure and payroll inputs."><Input type="number" min={100000} step={50000} value={form.ctcAnnual} onChange={(e) => setForm({ ...form, ctcAnnual: e.target.value })} /></Field>
          {editingId ? (
            <Field label="Status"><Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as EmployeeStatus })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
          ) : (
            <Field label="Login role" hint="Creates a role-based login. Choose 'No login' for field or contract staff."><Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as FormState['role'] })}><option value="none">No login account</option>{(['employee', 'manager', 'recruiter', 'payroll_officer', 'hr_admin', 'auditor', 'executive', 'super_admin'] as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</Select></Field>
          )}
          <Field label="Skills" className="sm:col-span-2" hint="Comma-separated, e.g. SQL, Product Analytics, Storytelling"><Textarea className="min-h-[70px]" value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} placeholder="Add key skills..." /></Field>
        </div>
      </Modal>

      {/* Import modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Bulk import employees"
        description="Upload a CSV or XLSX file. Every row is validated before anything is imported; an error report shows exactly what needs fixing."
        size="xl"
        footer={<><Button variant="secondary" onClick={() => setImportOpen(false)}>Cancel</Button><Button onClick={confirmImport} disabled={!importRows.some((r) => r.mapped && !r.errors.length)}>Import {importRows.filter((r) => r.mapped && !r.errors.length).length} valid rows</Button></>}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-ink-300 bg-ink-50/60 px-5 py-4 text-sm font-semibold text-ink-600 transition hover:border-brand-300 hover:bg-brand-50/50">
            <Upload className="h-4 w-4" /> {importFileName || 'Choose CSV or XLSX file'}
            <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onImportFile(f); }} />
          </label>
          <Button variant="secondary" size="sm" icon={Download} onClick={downloadTemplate}>Download template</Button>
        </div>
        {!!importRows.length && (
          <div className="mt-4 overflow-x-auto rounded-xl border border-ink-200">
            <table className="table-base min-w-[760px]">
              <thead><tr><th>Row</th><th>Name</th><th>Email</th><th>Department</th><th>Join date</th><th>CTC</th><th>Validation</th></tr></thead>
              <tbody>
                {importRows.map((r, i) => (
                  <tr key={i} className={r.errors.length ? 'bg-rose-50/40' : ''}>
                    <td className="text-xs text-ink-500">{i + 2}</td>
                    <td className="text-xs font-semibold text-ink-800">{String(r.raw.firstName ?? '')} {String(r.raw.lastName ?? '')}</td>
                    <td className="text-xs">{String(r.raw.email ?? '')}</td>
                    <td className="text-xs">{String(r.raw.departmentId ?? r.raw.department ?? '')}</td>
                    <td className="text-xs">{String(r.raw.joinDate ?? '')}</td>
                    <td className="text-xs">{String(r.raw.ctcAnnual ?? '')}</td>
                    <td>{r.errors.length ? <span className="text-[11px] font-medium text-rose-600">{r.errors.join('; ')}</span> : <Badge tone="success">Ready</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!importRows.length && (
          <div className="mt-4 rounded-xl border border-ink-200 bg-ink-50/50 p-4 text-xs leading-relaxed text-ink-600">
            <p className="font-bold text-ink-800">Template columns</p>
            <p className="mt-1">{sampleCSVHeaders().join(', ')}</p>
            <p className="mt-2">Department and location can be names or IDs. Dates must be YYYY-MM-DD. Imported employees get an Employee login with demo PIN 1982.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
