import { useMemo, useState } from 'react';
import { Award, BookOpen, CheckCircle2, Clock, Download, GraduationCap, Plus, Search, TrendingUp, Users } from 'lucide-react';
import { useAppStore } from '../store';
import type { Enrollment, SuccessionPlan } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, ProgressBar, SearchInput, Select, StatCard, Tabs, Textarea, toast } from '../components/ui';
import { certificatePDF } from '../lib/exports';
import { cn, fmtDate, fullName, todayISO, uid } from '../lib/utils';

const TONE: Record<Enrollment['status'], 'neutral' | 'info' | 'success' | 'danger'> = { Assigned: 'neutral', 'In Progress': 'info', Completed: 'success', Overdue: 'danger' };

export default function Learning() {
  const courses = useAppStore((s) => s.courses);
  const enrollments = useAppStore((s) => s.enrollments);
  const succession = useAppStore((s) => s.successionPlans);
  const employees = useAppStore((s) => s.employees);
  const departments = useAppStore((s) => s.departments);
  const accounts = useAppStore((s) => s.accounts);
  const session = useAppStore((s) => s.session);
  const enrollInCourse = useAppStore((s) => s.enrollInCourse);
  const updateProgress = useAppStore((s) => s.updateEnrollmentProgress);
  const assignMandatory = useAppStore((s) => s.assignMandatoryTraining);
  const saveCourse = useAppStore((s) => s.saveCourse);
  const updateSuccession = useAppStore((s) => s.updateSuccessionPlan);
  const account = accounts.find((a) => a.id === session?.accountId);
  const me = employees.find((e) => e.id === account?.employeeId);
  const role = account?.role || 'employee';
  const isHr = ['super_admin', 'hr_admin'].includes(role);
  const isManager = role === 'manager';
  const canAssign = isHr || isManager;
  const isViewer = ['auditor', 'executive'].includes(role);
  const teamIds = useMemo(() => me ? [me.id, ...employees.filter((e) => e.managerId === me.id).map((e) => e.id)] : [], [employees, me]);
  const scopeIds = isHr || isViewer ? employees.map((e) => e.id) : teamIds;

  const [tab, setTab] = useState('my');
  const [search, setSearch] = useState('');
  const [assignCourse, setAssignCourse] = useState<string | null>(null);
  const [assignIds, setAssignIds] = useState<string[]>([]);
  const [courseOpen, setCourseOpen] = useState(false);
  const [courseForm, setCourseForm] = useState({ title: '', category: 'Compliance', format: 'E-learning' as 'Video' | 'Workshop' | 'E-learning' | 'Classroom', durationMins: 60, mandatory: true, description: '', skills: '', providerName: 'Internal Academy' });
  const [planEdit, setPlanEdit] = useState<SuccessionPlan | null>(null);
  const [planReady, setPlanReady] = useState<string[]>([]);
  const [planNotes, setPlanNotes] = useState('');

  const courseOf = (id: string) => courses.find((c) => c.id === id);
  const empOf = (id: string) => employees.find((e) => e.id === id);
  const myEnrollments = enrollments.filter((e) => e.employeeId === me?.id);
  const teamEnrollments = enrollments.filter((e) => scopeIds.includes(e.employeeId));
  const done = myEnrollments.filter((e) => e.status === 'Completed').length;
  const overdue = teamEnrollments.filter((e) => e.status !== 'Completed' && e.dueDate < todayISO());
  const mandatoryCourses = courses.filter((c) => c.mandatory);

  const actOnProgress = (en: Enrollment, value: number) => {
    const res = updateProgress(en.id, value); toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok && value >= 100) { const c = courseOf(en.courseId); if (c?.hasCertificate && me) toast(`Certificate ready for ${c.title}. Download it from My Learning.`, 'success'); }
  };

  const downloadCertificate = (en: Enrollment) => {
    const c = courseOf(en.courseId); const emp = empOf(en.employeeId); if (!c || !emp) return;
    certificatePDF({ filename: `certificate_${c.title.replace(/\s+/g, '_')}_${emp.id}.pdf`, recipientName: fullName(emp), courseTitle: c.title, providerName: c.provider === 'Internal' ? 'NovaOrbit Internal Academy' : c.providerName, date: fmtDate(en.completedAt || todayISO()), certificateId: en.certificateId || `NOVA-CERT-${en.id}`, score: en.score });
    toast('Certificate PDF downloaded.', 'success');
  };

  const openAssign = (courseId: string) => {
    const c = courseOf(courseId);
    const eligible = employees.filter((e) => e.status !== 'Terminated' && (canAssign && isHr ? true : teamIds.includes(e.id) || e.id === me?.id) && (!c || c.departments === 'all' || c.departments.includes(e.departmentId)));
    setAssignCourse(courseId); setAssignIds([]); setAssignTargets(eligible);
  };
  const [assignTargets, setAssignTargets] = useState<typeof employees>([]);
  const confirmAssign = () => {
    if (!assignCourse) return;
    if (!assignIds.length) { toast('Select at least one employee.', 'error'); return; }
    const res = enrollInCourse(assignCourse, assignIds); toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) { setAssignCourse(null); setAssignIds([]); }
  };

  const createCourse = () => {
    if (!courseForm.title.trim()) { toast('Course title is required.', 'error'); return; }
    saveCourse({ id: uid('CRS'), title: courseForm.title.trim(), provider: courseForm.providerName === 'Internal Academy' ? 'Internal' : 'External', providerName: courseForm.providerName, category: courseForm.category, format: courseForm.format, durationMins: Number(courseForm.durationMins) || 60, mandatory: courseForm.mandatory, targetRoles: 'all', departments: 'all', description: courseForm.description || 'Internal course', skills: courseForm.skills.split(',').map((s) => s.trim()).filter(Boolean), hasCertificate: true, certificateValidityMonths: 12 });
    toast(`Course "${courseForm.title}" added to the catalog.`, 'success'); setCourseOpen(false); setCourseForm({ ...courseForm, title: '', description: '', skills: '' });
  };

  const openPlan = (p: SuccessionPlan) => { setPlanEdit(p); setPlanReady(p.readyNowIds); setPlanNotes(p.notes); };
  const savePlan = () => { if (!planEdit) return; updateSuccession({ ...planEdit, readyNowIds: planReady, notes: planNotes }); toast('Succession plan updated.', 'success'); setPlanEdit(null); };

  const skillGaps = useMemo(() => {
    const required = Array.from(new Set(mandatoryCourses.flatMap((c) => c.skills))).slice(0, 8);
    return Array.from(new Set(scopeIds)).map((id) => { const e = empOf(id); if (!e) return null; const owned = new Set(e.skills.map((s) => s.toLowerCase())); const missing = required.filter((s) => !owned.has(s.toLowerCase())); return { e, missing, pct: required.length ? Math.round(((required.length - missing.length) / required.length) * 100) : 100 }; }).filter(Boolean) as { e: NonNullable<ReturnType<typeof empOf>>; missing: string[]; pct: number }[];
  }, [mandatoryCourses, scopeIds, employees]);

  const shownCatalog = courses.filter((c) => !search.trim() || `${c.title} ${c.category} ${c.description} ${c.skills.join(' ')}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div>
      <PageHeader eyebrow="Hire & grow" title="Learning & development" subtitle="Course catalog, enrollments, mandatory compliance training, verifiable certificates, skill-gap analysis and succession planning."
        actions={isHr ? <Button icon={Plus} onClick={() => setCourseOpen(true)}>Add course</Button> : undefined} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="My courses completed" value={done} icon={GraduationCap} hint={`${myEnrollments.filter((e) => e.status !== 'Completed').length} in progress / assigned`} tone="brand" />
        <StatCard label="Courses in catalog" value={courses.length} icon={BookOpen} hint={`${mandatoryCourses.length} mandatory`} tone="info" />
        <StatCard label="Team overdue training" value={overdue.length} icon={Clock} hint={`${teamEnrollments.length} enrollments in scope`} tone={overdue.length ? 'danger' : 'success'} />
        <StatCard label="Team completion rate" value={`${teamEnrollments.length ? Math.round((teamEnrollments.filter((e) => e.status === 'Completed').length / teamEnrollments.length) * 100) : 0}%`} icon={CheckCircle2} hint={isHr || isViewer ? 'Company-wide' : 'My team + me'} tone="success" />
      </div>

      {overdue.length > 0 && canAssign && <InfoBanner tone="danger" className="mb-5" title={`${overdue.length} mandatory or assigned course${overdue.length === 1 ? ' is' : 's are'} overdue`}>Overdue training is visible on the Team & compliance tab. Send a reminder or follow up in the next 1:1. Compliance training completion is tracked for audits.</InfoBanner>}

      <Tabs className="mb-5" active={tab} onChange={setTab} tabs={[{ id: 'my', label: 'My learning' }, { id: 'catalog', label: 'Course catalog' }, { id: 'team', label: 'Team & compliance' }, { id: 'careers', label: 'Skills & careers' }]} />

      {tab === 'my' && (
        !myEnrollments.length ? <EmptyState icon={GraduationCap} title="No courses assigned yet" description="Browse the catalog and enroll in a course to start learning." action={<Button size="sm" onClick={() => setTab('catalog')}>Browse catalog</Button>} /> : (
          <div className="grid gap-4 lg:grid-cols-2">
            {myEnrollments.map((en) => { const c = courseOf(en.courseId); if (!c) return null; const isOver = en.status !== 'Completed' && en.dueDate < todayISO(); return (
              <Card key={en.id} className="p-5">
                <div className="flex items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-1.5"><Badge tone="brand">{c.category}</Badge>{c.mandatory && <Badge tone="warning">Mandatory</Badge>}<Badge tone={isOver ? 'danger' : TONE[en.status]}>{isOver ? 'Overdue' : en.status}</Badge></div><h3 className="mt-2 font-display text-base font-bold text-ink-900">{c.title}</h3><p className="mt-0.5 text-[11px] text-ink-500">{c.providerName} · {c.format} · {c.durationMins} min · due {fmtDate(en.dueDate)}</p></div><div className="text-right"><p className="font-display text-2xl font-bold text-ink-900">{en.progress}%</p></div></div>
                <p className="mt-2 text-xs leading-relaxed text-ink-600">{c.description}</p>
                <div className="mt-3"><ProgressBar value={en.progress} tone={en.status === 'Completed' ? 'success' : 'brand'} /></div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {en.status !== 'Completed' && <><Button size="xs" variant="secondary" icon={TrendingUp} onClick={() => actOnProgress(en, Math.min(100, en.progress + 25))}>Continue learning (+25%)</Button>{en.progress < 100 && <Button size="xs" variant="ghost" onClick={() => actOnProgress(en, 100)}>Mark complete</Button>}</>}
                  {en.status === 'Completed' && <><Badge tone="success"><CheckCircle2 className="h-3 w-3" /> Completed {en.completedAt ? fmtDate(en.completedAt) : ''}{en.score ? ` · score ${en.score}%` : ''}</Badge>{c.hasCertificate && <Button size="xs" icon={Download} onClick={() => downloadCertificate(en)}>Certificate PDF</Button>}</>}
                </div>
              </Card>
            ); })}
          </div>
        )
      )}

      {tab === 'catalog' && (
        <>
          <div className="mb-4"><SearchInput value={search} onChange={setSearch} placeholder="Search courses, categories or skills..." className="sm:max-w-sm" /></div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shownCatalog.map((c) => { const mine = myEnrollments.find((e) => e.courseId === c.id); const enrolledCount = enrollments.filter((e) => e.courseId === c.id).length; return (
              <Card key={c.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><BookOpen className="h-5 w-5" /></span><div className="flex flex-wrap justify-end gap-1">{c.mandatory && <Badge tone="warning">Mandatory</Badge>}<Badge tone="neutral">{c.format}</Badge></div></div>
                <h3 className="mt-3 font-display text-base font-bold text-ink-900">{c.title}</h3>
                <p className="text-[11px] text-ink-500">{c.providerName} · {c.category} · {c.durationMins} min</p>
                <p className="mt-2 flex-1 text-xs leading-relaxed text-ink-600">{c.description}</p>
                {c.skills.length > 0 && <div className="mt-3 flex flex-wrap gap-1">{c.skills.map((s) => <span key={s} className="rounded-md bg-ink-100 px-1.5 py-0.5 text-[10px] font-medium text-ink-600">{s}</span>)}</div>}
                <p className="mt-3 text-[11px] text-ink-400">{enrolledCount} enrolled · {c.hasCertificate ? 'Certificate on completion' : 'No certificate'}{c.certificateValidityMonths ? ` · valid ${c.certificateValidityMonths} months` : ''}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {mine ? <Badge tone={mine.status === 'Completed' ? 'success' : 'info'}>{mine.status === 'Completed' ? 'Completed' : mine.status === 'In Progress' ? `In progress · ${mine.progress}%` : 'Enrolled'}</Badge> : <Button size="sm" icon={Plus} onClick={() => { const r = enrollInCourse(c.id, [me!.id]); toast(r.message, r.ok ? 'success' : 'error'); }}>Enroll myself</Button>}
                  {canAssign && <Button size="sm" variant="secondary" icon={Users} onClick={() => openAssign(c.id)}>Assign</Button>}
                </div>
              </Card>
            ); })}
          </div>
        </>
      )}

      {tab === 'team' && (
        <div className="space-y-5">
          <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div><h3 className="text-sm font-bold text-ink-900">Mandatory training compliance</h3><p className="text-[11px] text-ink-500">Auto-assign all mandatory courses (POSH, information security, code of conduct, data privacy) to employees who have not completed them.</p></div>
            {canAssign && <Button size="sm" icon={Plus} onClick={() => { const r = assignMandatory(); toast(r.message, r.ok ? 'success' : 'info'); }}>Assign mandatory training</Button>}
          </Card>
          <Card className="overflow-hidden">
            <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Enrollments in scope</h3><p className="text-[11px] text-ink-500">{isHr || isViewer ? 'All employees' : 'You and your direct reports'} · {teamEnrollments.length} records</p></div>
            {!teamEnrollments.length ? <EmptyState icon={GraduationCap} title="No enrollments yet" description="Assign a course to get started." /> : (
              <div className="max-h-[520px] overflow-auto"><table className="table-base min-w-[880px]"><thead className="sticky top-0 z-10 bg-white"><tr><th>Employee</th><th>Course</th><th>Type</th><th>Progress</th><th>Due</th><th>Status</th><th className="text-right">Action</th></tr></thead><tbody>
                {teamEnrollments.slice().sort((a, b) => Number(a.status === 'Completed') - Number(b.status === 'Completed') || a.dueDate.localeCompare(b.dueDate)).map((en) => { const e = empOf(en.employeeId); const c = courseOf(en.courseId); if (!c) return null; const isOver = en.status !== 'Completed' && en.dueDate < todayISO(); return (
                  <tr key={en.id}><td><div className="flex items-center gap-2"><Avatar employee={e} size="xs" /><div><p className="text-xs font-semibold text-ink-800">{e ? fullName(e) : en.employeeId}</p><p className="text-[10px] text-ink-500">{e ? departments.find((d) => d.id === e.departmentId)?.name : ''}</p></div></div></td><td><p className="text-xs font-medium text-ink-800">{c.title}</p><p className="text-[10px] text-ink-500">{c.category}</p></td><td>{c.mandatory ? <Badge tone="warning">Mandatory</Badge> : <Badge tone="neutral">Optional</Badge>}</td><td><div className="flex w-28 items-center gap-2"><ProgressBar value={en.progress} /><span className="text-[10px] font-bold text-ink-600">{en.progress}%</span></div></td><td className="text-xs text-ink-500">{fmtDate(en.dueDate)}</td><td><Badge tone={isOver ? 'danger' : TONE[en.status]}>{isOver ? 'Overdue' : en.status}</Badge></td>
                    <td className="text-right">{en.status !== 'Completed' && en.employeeId === me?.id && <Button size="xs" variant="secondary" onClick={() => actOnProgress(en, Math.min(100, en.progress + 25))}>Continue</Button>}{en.status === 'Completed' && c.hasCertificate && (en.employeeId === me?.id || isHr) && <Button size="xs" variant="secondary" icon={Download} onClick={() => { setTab('my'); downloadCertificate(en); }}>Certificate</Button>}</td></tr>
                ); })}
              </tbody></table></div>
            )}
          </Card>
        </div>
      )}

      {tab === 'careers' && (
        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="border-b border-ink-100 p-4"><h3 className="text-sm font-bold text-ink-900">Skill-gap analysis</h3><p className="text-[11px] text-ink-500">Compares employee skills against skills covered by mandatory training. Use it to plan learning and internal mobility.</p></div>
            <div className="overflow-x-auto"><table className="table-base min-w-[820px]"><thead><tr><th>Employee</th><th>Department</th><th>Mandatory skill coverage</th><th>Missing skills (learning opportunities)</th></tr></thead><tbody>
              {skillGaps.slice(0, 20).map(({ e, missing, pct }) => (
                <tr key={e.id}><td><div className="flex items-center gap-2"><Avatar employee={e} size="xs" /><div><p className="text-xs font-semibold text-ink-800">{fullName(e)}</p><p className="text-[10px] text-ink-500">{e.designation}</p></div></div></td><td className="text-xs text-ink-600">{departments.find((d) => d.id === e.departmentId)?.name}</td><td><div className="flex w-36 items-center gap-2"><ProgressBar value={pct} tone={pct >= 70 ? 'success' : pct >= 40 ? 'warning' : 'danger'} /><span className="text-[10px] font-bold text-ink-600">{pct}%</span></div></td><td><div className="flex flex-wrap gap-1">{missing.length ? missing.map((s) => <span key={s} className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">{s}</span>) : <Badge tone="success">No gaps</Badge>}</div></td></tr>
              ))}
            </tbody></table></div>
          </Card>
          <div>
            <h3 className="mb-1 text-sm font-bold text-ink-900">Succession plans</h3>
            <p className="mb-3 text-[11px] text-ink-500">Key roles with ready-now and ready-later successors. Review every quarter in talent discussions.</p>
            <div className="grid gap-4 lg:grid-cols-2">
              {succession.map((p) => { const inc = empOf(p.incumbentId); return (
                <Card key={p.id} className="p-5">
                  <div className="flex items-start justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-wide text-brand-600">Key role</p><h3 className="font-display text-base font-bold text-ink-900">{p.roleTitle}</h3><p className="mt-0.5 text-[11px] text-ink-500">Incumbent: {inc ? `${fullName(inc)} · ${inc.designation}` : 'Vacant'}</p></div>{isHr && <Button size="xs" variant="secondary" onClick={() => openPlan(p)}>Edit plan</Button>}</div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-emerald-50/70 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Ready now</p><div className="mt-1.5 space-y-1.5">{p.readyNowIds.map((id) => { const e = empOf(id); return e ? <p key={id} className="flex items-center gap-1.5 text-xs font-medium text-ink-800"><Avatar employee={e} size="xs" className="!h-5 !w-5 !text-[8px]" />{fullName(e)}</p> : null; })}{!p.readyNowIds.length && <p className="text-[11px] text-ink-400">None identified yet</p>}</div></div>
                    <div className="rounded-xl bg-sky-50/70 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-sky-700">Ready 1–2 years</p><div className="mt-1.5 space-y-1.5">{p.readyLaterIds.map((id) => { const e = empOf(id); return e ? <p key={id} className="flex items-center gap-1.5 text-xs font-medium text-ink-800"><Avatar employee={e} size="xs" className="!h-5 !w-5 !text-[8px]" />{fullName(e)}</p> : null; })}{!p.readyLaterIds.length && <p className="text-[11px] text-ink-400">None identified yet</p>}</div></div>
                  </div>
                  {p.notes && <p className="mt-3 rounded-xl border border-ink-100 p-3 text-xs leading-relaxed text-ink-600">{p.notes}</p>}
                </Card>
              ); })}
            </div>
          </div>
        </div>
      )}

      <Modal open={!!assignCourse} onClose={() => setAssignCourse(null)} title="Assign course" description={assignCourse ? `${courseOf(assignCourse)?.title} — select employees. Those already enrolled are skipped automatically.` : ''} size="lg" footer={<><Button variant="secondary" onClick={() => setAssignCourse(null)}>Cancel</Button><Button icon={Users} onClick={confirmAssign} disabled={!assignIds.length}>Assign to {assignIds.length} employee{assignIds.length === 1 ? '' : 's'}</Button></>}>
        {assignCourse && (() => { const c = courseOf(assignCourse); const already = new Set(enrollments.filter((e) => e.courseId === assignCourse).map((e) => e.employeeId)); return (
          <div>
            <div className="mb-3 flex flex-wrap gap-2"><Button size="xs" variant="secondary" onClick={() => setAssignIds(assignTargets.filter((e) => !already.has(e.id)).map((e) => e.id))}>Select all eligible</Button><Button size="xs" variant="ghost" onClick={() => setAssignIds([])}>Clear</Button><span className="self-center text-[11px] text-ink-500">{c?.departments === 'all' ? 'All departments' : 'Department-restricted'} · {assignTargets.length} eligible</span></div>
            <div className="max-h-[340px] space-y-1.5 overflow-auto rounded-xl border border-ink-200 p-2">
              {assignTargets.map((e) => { const isEnrolled = already.has(e.id); return (
                <label key={e.id} className={cn('flex items-center gap-3 rounded-xl px-3 py-2', isEnrolled ? 'opacity-50' : 'cursor-pointer hover:bg-ink-50')}><input type="checkbox" disabled={isEnrolled} checked={isEnrolled || assignIds.includes(e.id)} onChange={(ev) => setAssignIds(ev.target.checked ? [...assignIds, e.id] : assignIds.filter((x) => x !== e.id))} className="accent-brand-600" /><Avatar employee={e} size="xs" /><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-ink-800">{fullName(e)}</p><p className="truncate text-[10px] text-ink-500">{e.designation} · {departments.find((d) => d.id === e.departmentId)?.name}</p></div>{isEnrolled && <Badge tone="neutral">Already enrolled</Badge>}</label>
              ); })}
              {!assignTargets.length && <p className="p-3 text-xs text-ink-500">No eligible employees for this course in your scope.</p>}
            </div>
          </div>
        ); })()}
      </Modal>

      <Modal open={courseOpen} onClose={() => setCourseOpen(false)} title="Add course to catalog" description="New courses are available immediately for self-enrollment and manager assignment." size="lg" footer={<><Button variant="secondary" onClick={() => setCourseOpen(false)}>Cancel</Button><Button icon={Plus} onClick={createCourse}>Add course</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Course title" required className="sm:col-span-2"><Input value={courseForm.title} onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })} placeholder="e.g. Advanced Excel for HR Analytics" /></Field>
          <Field label="Category"><Select value={courseForm.category} onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}>{['Compliance', 'Leadership', 'Technical', 'Product', 'Sales', 'Communication', 'Wellbeing', 'Finance'].map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Format"><Select value={courseForm.format} onChange={(e) => setCourseForm({ ...courseForm, format: e.target.value as typeof courseForm.format })}>{['Video', 'Workshop', 'E-learning', 'Classroom'].map((f) => <option key={f}>{f}</option>)}</Select></Field>
          <Field label="Duration (minutes)"><Input type="number" min={10} step={5} value={courseForm.durationMins} onChange={(e) => setCourseForm({ ...courseForm, durationMins: Number(e.target.value) })} /></Field>
          <Field label="Provider"><Input value={courseForm.providerName} onChange={(e) => setCourseForm({ ...courseForm, providerName: e.target.value })} /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea className="min-h-[70px]" value={courseForm.description} onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })} placeholder="Learning outcomes and who should attend." /></Field>
          <Field label="Skills covered" className="sm:col-span-2" hint="Comma-separated. Used in skill-gap analysis."><Input value={courseForm.skills} onChange={(e) => setCourseForm({ ...courseForm, skills: e.target.value })} placeholder="e.g. Excel, Data visualization, HR metrics" /></Field>
          <div className="sm:col-span-2"><label className="flex items-center gap-2 text-xs text-ink-700"><input type="checkbox" checked={courseForm.mandatory} onChange={(e) => setCourseForm({ ...courseForm, mandatory: e.target.checked })} className="accent-brand-600" /> Mandatory compliance training — auto-assigned to all eligible employees</label></div>
        </div>
      </Modal>

      <Modal open={!!planEdit} onClose={() => setPlanEdit(null)} title="Edit succession plan" description={planEdit?.roleTitle} size="lg" footer={<><Button variant="secondary" onClick={() => setPlanEdit(null)}>Cancel</Button><Button onClick={savePlan}>Save plan</Button></>}>
        {planEdit && (() => { const inc = empOf(planEdit.incumbentId); return (
          <div className="space-y-4">
            <div><p className="mb-2 text-xs font-bold text-ink-700">Ready now successors</p><div className="grid max-h-[160px] gap-1.5 overflow-auto rounded-xl border border-ink-200 p-2 sm:grid-cols-2">{employees.filter((e) => e.status !== 'Terminated' && e.id !== inc?.id).map((e) => <label key={e.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-ink-50"><input type="checkbox" checked={planReady.includes(e.id)} onChange={(ev) => setPlanReady(ev.target.checked ? [...planReady, e.id] : planReady.filter((x) => x !== e.id))} className="accent-brand-600" /><span className="text-xs text-ink-700">{fullName(e)} <span className="text-ink-400">· {e.designation}</span></span></label>)}</div></div>
            <div><p className="mb-2 text-xs font-bold text-ink-700">Ready 1–2 years successors</p><div className="flex flex-wrap gap-1.5">{planEdit.readyLaterIds.map((id) => { const e = empOf(id); return e ? <Badge key={id} tone="info">{fullName(e)}</Badge> : null; })}{!planEdit.readyLaterIds.length && <p className="text-[11px] text-ink-400">No ready-later successors recorded.</p>}</div><p className="mt-1 text-[10px] text-ink-400">Ready-now selections are saved by the checkboxes above; ready-later lists are kept from the existing plan in this demo.</p></div>
            <Field label="Development notes"><Textarea className="min-h-[80px]" value={planNotes} onChange={(e) => setPlanNotes(e.target.value)} placeholder="Development actions, exposure needed, risks..." /></Field>
          </div>
        ); })()}
      </Modal>
    </div>
  );
}
