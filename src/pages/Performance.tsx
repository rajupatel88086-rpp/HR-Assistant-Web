import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Flag, MessageSquareHeart, Plus, Star, Target, TrendingUp, Users } from 'lucide-react';
import { useAppStore } from '../store';
import type { Goal, PIP, Review, ReviewCycle, Survey } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, ProgressBar, Select, StatCard, Tabs, Textarea, Toggle, toast } from '../components/ui';
import { cn, fmtDate, fullName, todayISO } from '../lib/utils';

const GOAL_TONE: Record<Goal['status'], 'success' | 'warning' | 'danger' | 'info'> = { 'On Track': 'success', 'At Risk': 'warning', 'Off Track': 'danger', Completed: 'info' };
const REVIEW_TONE: Record<string, 'neutral' | 'warning' | 'info' | 'success'> = { Pending: 'neutral', 'In Progress': 'warning', Submitted: 'info', Acknowledged: 'success' };

export default function Performance() {
  const [params, setParams] = useSearchParams();
  const employees = useAppStore((s) => s.employees);
  const departments = useAppStore((s) => s.departments);
  const accounts = useAppStore((s) => s.accounts);
  const session = useAppStore((s) => s.session);
  const goals = useAppStore((s) => s.goals);
  const cycles = useAppStore((s) => s.reviewCycles);
  const reviews = useAppStore((s) => s.reviews);
  const competencies = useAppStore((s) => s.competencies);
  const feedback = useAppStore((s) => s.feedback);
  const oneOnOnes = useAppStore((s) => s.oneOnOnes);
  const surveys = useAppStore((s) => s.surveys);
  const pips = useAppStore((s) => s.pips);
  const store = useAppStore();
  const account = accounts.find((a) => a.id === session?.accountId);
  const me = employees.find((e) => e.id === account?.employeeId);
  const role = account?.role || 'employee';
  const isHr = ['super_admin', 'hr_admin'].includes(role);
  const isManager = role === 'manager';
  const isViewer = ['auditor', 'executive'].includes(role);
  const canManage = isHr || isManager;
  const teamIds = useMemo(() => me ? [me.id, ...employees.filter((e) => e.managerId === me.id).map((e) => e.id)] : [], [employees, me]);
  const inScope = (empId: string) => isHr || isViewer || teamIds.includes(empId);
  const empOf = (id: string | null | undefined) => employees.find((e) => e.id === id);

  const [tab, setTab] = useState(params.get('tab') || 'goals');
  const changeTab = (t: string) => { setTab(t); setParams(t === 'goals' ? {} : { tab: t }, { replace: true }); };
  useEffect(() => { const t = params.get('tab'); if (t) setTab(t); }, [params]);
  const [cycleId, setCycleId] = useState(cycles.find((c) => c.status === 'Active')?.id || cycles[0]?.id || '');
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalEdit, setGoalEdit] = useState<Goal | null>(null);
  const [goalForm, setGoalForm] = useState({ title: '', description: '', type: 'OKR' as Goal['type'], ownerId: me?.id || '', parentGoalId: '', cycle: 'FY 2026-27', target: '', unit: '%', dueDate: todayISO(), weight: 20 });
  const [checkGoal, setCheckGoal] = useState<Goal | null>(null);
  const [checkForm, setCheckForm] = useState({ progress: 0, note: '' });
  const [reviewEdit, setReviewEdit] = useState<Review | null>(null);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [reviewForm, setReviewForm] = useState({ strengths: '', improvements: '' });
  const [calib, setCalib] = useState<Review | null>(null);
  const [calibRating, setCalibRating] = useState(3);
  const [cycleOpen, setCycleOpen] = useState(false);
  const [cycleForm, setCycleForm] = useState({ name: '', type: 'Half-Yearly' as ReviewCycle['type'], startDate: todayISO(), endDate: todayISO(), dueDate: todayISO(), includeSelf: true, includePeer: true, includeManager: true, include360: false });
  const [fbOpen, setFbOpen] = useState(false);
  const [fbForm, setFbForm] = useState({ toId: '', type: 'Praise' as 'Praise' | 'Recognition' | 'Constructive', visibility: 'Public' as 'Public' | 'Manager Only', message: '' });
  const [oneOpen, setOneOpen] = useState(false);
  const [oneForm, setOneForm] = useState({ id: '', employeeId: '', date: todayISO(), agenda: '', notes: '' });
  const [actionText, setActionText] = useState<Record<string, string>>({});
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [surveyForm, setSurveyForm] = useState({ title: '', description: '', type: 'Pulse' as Survey['type'], anonymous: true, endDate: todayISO(), audienceDept: 'all', questions: 'How happy are you at work this quarter?\nWhat is one thing we should improve?' });
  const [respondSurvey, setRespondSurvey] = useState<Survey | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | number>>({});
  const [pipOpen, setPipOpen] = useState(false);
  const [pipForm, setPipForm] = useState({ employeeId: '', startDate: todayISO(), endDate: todayISO(), concerns: '', expectations: '' });

  const activeCycle = cycles.find((c) => c.id === cycleId) || cycles[0];
  const myGoals = goals.filter((g) => g.ownerId === me?.id);
  const visibleGoals = goals.filter((g) => inScope(g.ownerId)).filter((g) => !activeCycle || true);
  const cycleReviews = reviews.filter((r) => r.cycleId === activeCycle?.id);
  const myReviews = cycleReviews.filter((r) => r.employeeId === me?.id || r.reviewerId === me?.id);
  const visibleReviews = isHr || isViewer ? cycleReviews : isManager ? cycleReviews.filter((r) => teamIds.includes(r.employeeId) || r.reviewerId === me?.id) : myReviews;
  const visibleFeedback = feedback.filter((f) => f.visibility === 'Public' || f.fromId === me?.id || f.toId === me?.id || isHr || (isManager && teamIds.includes(f.toId)));
  const myO2O = oneOnOnes.filter((o) => isHr || isViewer ? true : teamIds.includes(o.employeeId) || o.managerId === me?.id);
  const visiblePips = pips.filter((p) => inScope(p.employeeId));

  const openGoalModal = (g?: Goal) => {
    if (g) { setGoalEdit(g); setGoalForm({ title: g.title, description: g.description, type: g.type, ownerId: g.ownerId, parentGoalId: g.parentGoalId || '', cycle: g.cycle, target: g.target, unit: g.unit, dueDate: g.dueDate, weight: g.weight }); }
    else { setGoalEdit(null); setGoalForm({ title: '', description: '', type: 'OKR', ownerId: me?.id || '', parentGoalId: '', cycle: 'FY 2026-27', target: '', unit: '%', dueDate: todayISO(), weight: 20 }); }
    setGoalOpen(true);
  };
  const saveGoal = () => {
    if (!goalForm.title.trim() || !goalForm.target.trim()) { toast('Goal title and target are required.', 'error'); return; }
    const res = store.saveGoal({ ...goalForm, id: goalEdit?.id, ownerId: canManage ? goalForm.ownerId : me!.id, parentGoalId: goalForm.parentGoalId || null, weight: Number(goalForm.weight) || 10 });
    toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) setGoalOpen(false);
  };
  const saveCheckIn = () => {
    if (!checkGoal) return; if (!checkForm.note.trim()) { toast('Add a short progress note.', 'error'); return; }
    const res = store.addGoalCheckIn(checkGoal.id, Number(checkForm.progress), checkForm.note.trim());
    toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) { setCheckGoal(null); setCheckForm({ progress: 0, note: '' }); }
  };
  const openReview = (r: Review) => {
    const init: Record<string, number> = {}; competencies.forEach((c) => { init[c.id] = r.ratings[c.id] || 3; });
    setRatings(init); setReviewForm({ strengths: r.strengths, improvements: r.improvements }); setReviewEdit(r);
  };
  const saveReview = () => {
    if (!reviewEdit) return; const res = store.submitReview(reviewEdit.id, ratings, reviewForm.strengths, reviewForm.improvements);
    toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) setReviewEdit(null);
  };
  const createCycle = () => {
    if (!cycleForm.name.trim()) { toast('Cycle name is required.', 'error'); return; }
    const res = store.createReviewCycle({ ...cycleForm, name: cycleForm.name.trim() });
    toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) { setCycleOpen(false); if (res.id) setCycleId(res.id); }
  };
  const addFeedback = () => {
    if (!fbForm.toId || !fbForm.message.trim()) { toast('Choose a colleague and write your feedback.', 'error'); return; }
    const res = store.addFeedback({ ...fbForm, message: fbForm.message.trim() }); toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) { setFbOpen(false); setFbForm({ ...fbForm, toId: '', message: '' }); }
  };
  const saveO2O = () => {
    if (!oneForm.employeeId || !oneForm.agenda.trim()) { toast('Choose a team member and add an agenda.', 'error'); return; }
    const res = store.saveOneOnOne({ id: oneForm.id || undefined, employeeId: oneForm.employeeId, date: oneForm.date, agenda: oneForm.agenda, notes: oneForm.notes }); toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) { setOneOpen(false); setOneForm({ id: '', employeeId: '', date: todayISO(), agenda: '', notes: '' }); }
  };
  const createSurvey = () => {
    const qs = surveyForm.questions.split('\n').map((q) => q.trim()).filter(Boolean);
    if (!surveyForm.title.trim() || !qs.length) { toast('Add a survey title and at least one question.', 'error'); return; }
    const res = store.createSurvey({ ...surveyForm, title: surveyForm.title.trim(), questions: qs }); toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) { setSurveyOpen(false); setSurveyForm({ ...surveyForm, title: '', description: '' }); }
  };
  const openRespond = (s: Survey) => { const init: Record<string, string | number> = {}; s.questions.forEach((q) => { init[q.id] = q.type === 'Text' ? '' : q.type === 'eNPS' ? 8 : 4; }); setAnswers(init); setRespondSurvey(s); };
  const sendResponse = () => {
    if (!respondSurvey) return;
    if (respondSurvey.questions.some((q) => q.type === 'Text' && !String(answers[q.id] || '').trim())) { toast('Please answer all questions.', 'error'); return; }
    const res = store.submitSurveyResponse(respondSurvey.id, answers); toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) setRespondSurvey(null);
  };
  const savePip = () => {
    if (!pipForm.employeeId || !pipForm.concerns.trim() || !pipForm.expectations.trim()) { toast('Choose an employee and describe concerns and expectations.', 'error'); return; }
    const res = store.savePIP(pipForm); toast(res.message, res.ok ? 'success' : 'error'); if (res.ok) { setPipOpen(false); setPipForm({ ...pipForm, employeeId: '', concerns: '', expectations: '' }); }
  };

  const enps = (s: Survey) => {
    const q = s.questions.find((x) => x.type === 'eNPS'); if (!q || !s.responses.length) return null;
    const vals = s.responses.map((r) => Number(r.answers[q.id])).filter((n) => Number.isFinite(n)); if (!vals.length) return null;
    return Math.round(((vals.filter((v) => v >= 9).length - vals.filter((v) => v <= 6).length) / vals.length) * 100);
  };

  return (
    <div>
      <PageHeader eyebrow="Hire & grow" title="Performance & growth" subtitle="Goals and OKRs with cascade and check-ins, review cycles, continuous feedback, 1:1s, surveys with eNPS, calibration and improvement plans."
        actions={canManage ? <Button icon={Plus} onClick={() => { setCycleOpen(true); setTab('reviews'); }}>New review cycle</Button> : undefined} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="My active goals" value={myGoals.filter((g) => g.status !== 'Completed').length} icon={Target} hint={`${myGoals.length ? Math.round(myGoals.reduce((a, g) => a + g.progress, 0) / myGoals.length) : 0}% average progress`} tone="brand" />
        <StatCard label="Reviews awaiting me" value={cycleReviews.filter((r) => r.reviewerId === me?.id && ['Pending', 'In Progress'].includes(r.status)).length} icon={Star} hint={activeCycle?.name || 'No active cycle'} tone="warning" />
        <StatCard label="Team goals at risk" value={visibleGoals.filter((g) => ['At Risk', 'Off Track'].includes(g.status)).length} icon={Flag} hint="Needs manager attention" tone="danger" />
        <StatCard label="Feedback shared" value={feedback.length} icon={MessageSquareHeart} hint={`${surveys.filter((s) => s.status === 'Active').length} active surveys`} tone="purple" />
      </div>

      <Tabs className="mb-5" active={tab} onChange={changeTab} tabs={[{ id: 'goals', label: 'Goals & OKRs' }, { id: 'reviews', label: 'Reviews & calibration' }, { id: 'feedback', label: 'Feedback & 1:1s' }, { id: 'surveys', label: 'Surveys & eNPS' }, ...(canManage || isViewer ? [{ id: 'pip', label: 'Improvement plans' }] : [])]} />

      {tab === 'goals' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-ink-500">Showing {isHr || isViewer ? 'company-wide' : isManager ? 'your team’s' : 'your'} goals. Align goals to a parent OKR to create a visible cascade.</p><Button size="sm" icon={Plus} onClick={() => openGoalModal()}>Add goal</Button></div>
          {!visibleGoals.length ? <EmptyState icon={Target} title="No goals yet" description="Create your first OKR or KPI and add check-ins to track progress." action={<Button size="sm" onClick={() => openGoalModal()}>Add goal</Button>} /> : (
            <div className="grid gap-4 lg:grid-cols-2">
              {visibleGoals.slice().sort((a, b) => b.progress - a.progress).map((g) => {
                const owner = empOf(g.ownerId); const parent = goals.find((x) => x.id === g.parentGoalId); const mine = g.ownerId === me?.id;
                return (
                  <Card key={g.id} className="p-5">
                    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-1.5"><Badge tone={g.type === 'OKR' ? 'brand' : 'info'}>{g.type}</Badge><Badge tone={GOAL_TONE[g.status]}>{g.status}</Badge><span className="text-[10px] font-semibold text-ink-400">{g.cycle}</span></div><h3 className="mt-2 font-display text-base font-bold text-ink-900">{g.title}</h3><p className="mt-1 text-xs leading-relaxed text-ink-600">{g.description}</p></div><div className="shrink-0 text-right"><p className="font-display text-2xl font-bold text-ink-900">{g.progress}%</p><p className="text-[10px] text-ink-400">weight {g.weight}%</p></div></div>
                    <div className="mt-3"><ProgressBar value={g.progress} tone={g.status === 'On Track' || g.status === 'Completed' ? 'success' : g.status === 'At Risk' ? 'warning' : 'danger'} /></div>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-ink-500"><span className="inline-flex items-center gap-1.5"><Avatar employee={owner} size="xs" className="!h-4 !w-4 !text-[8px]" />{owner ? fullName(owner) : g.ownerId}</span><span>Target: {g.target} {g.unit}</span><span>Due {fmtDate(g.dueDate)}</span></div>
                    {parent && <p className="mt-2 rounded-lg bg-brand-50/60 px-2.5 py-1.5 text-[11px] text-brand-700">↳ Aligned to: <b>{parent.title}</b></p>}
                    {g.checkIns.length > 0 && <div className="mt-3 rounded-xl border border-ink-100 p-3"><p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-ink-400">Latest check-in</p>{(() => { const c = g.checkIns[g.checkIns.length - 1]; return <div><p className="text-xs text-ink-700">{c.note}</p><p className="mt-0.5 text-[10px] text-ink-400">{c.by} · {fmtDate(c.date)} · {c.progress}%</p></div>; })()}</div>}
                    <div className="mt-3 flex flex-wrap gap-2">{mine && g.status !== 'Completed' && <Button size="xs" variant="secondary" icon={TrendingUp} onClick={() => { setCheckGoal(g); setCheckForm({ progress: g.progress, note: '' }); }}>Add check-in</Button>}{(mine || canManage) && <Button size="xs" variant="ghost" onClick={() => openGoalModal(g)}>Edit goal</Button>}</div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'reviews' && (
        <div className="space-y-5">
          <Card className="p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div className="flex flex-wrap items-end gap-3"><Field label="Review cycle" className="min-w-[260px]"><Select value={activeCycle?.id || ''} onChange={(e) => setCycleId(e.target.value)}>{cycles.map((c) => <option key={c.id} value={c.id}>{c.name} — {c.status}</option>)}</Select></Field>{activeCycle && <div className="flex flex-wrap gap-1.5 pb-2.5"><Badge tone={activeCycle.status === 'Active' ? 'success' : activeCycle.status === 'Completed' ? 'neutral' : 'info'}>{activeCycle.status}</Badge><Badge tone="neutral">{activeCycle.type}</Badge><Badge tone="neutral">Due {fmtDate(activeCycle.dueDate)}</Badge></div>}</div>
              {isHr && activeCycle && <div className="flex flex-wrap items-center gap-2 pb-1"><span className="text-[11px] text-ink-500">Cycle status</span><Select value={activeCycle.status} onChange={(e) => { store.updateReviewCycleStatus(activeCycle.id, e.target.value as ReviewCycle['status']); toast(`Cycle marked ${e.target.value}.`, 'success'); }} className="h-9 w-auto py-0 text-xs">{['Draft', 'Active', 'Calibration', 'Completed'].map((s) => <option key={s}>{s}</option>)}</Select></div>}
            </div>
            {activeCycle && <p className="mt-3 text-[11px] text-ink-500">Window {fmtDate(activeCycle.startDate)} → {fmtDate(activeCycle.endDate)} · Includes: {[activeCycle.includeSelf && 'Self', activeCycle.includePeer && 'Peer', activeCycle.includeManager && 'Manager', activeCycle.include360 && '360°'].filter(Boolean).join(', ')} · {cycleReviews.length} reviews generated</p>}
          </Card>
          {!visibleReviews.length ? <EmptyState icon={Star} title="No reviews in this cycle" description={isHr ? 'Create a new review cycle to generate self and manager reviews automatically.' : 'Reviews for you and your team will appear here.'} /> : (
            <div className="grid gap-4 lg:grid-cols-2">
              {visibleReviews.map((r) => { const emp = empOf(r.employeeId); const reviewer = empOf(r.reviewerId); const canFill = r.reviewerId === me?.id && ['Pending', 'In Progress'].includes(r.status); const canAck = r.employeeId === me?.id && r.status === 'Submitted'; return (
                <Card key={r.id} className="p-5">
                  <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><Avatar employee={emp} size="md" /><div><p className="text-sm font-bold text-ink-900">{emp ? fullName(emp) : r.employeeId}</p><p className="text-[11px] text-ink-500">{r.type} review · reviewer {reviewer ? fullName(reviewer) : r.reviewerId}</p></div></div><Badge tone={REVIEW_TONE[r.status] || 'neutral'}>{r.status}</Badge></div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">{r.overall > 0 ? <><Badge tone="brand">Overall {r.overall.toFixed(1)} / 5</Badge>{r.calibratedRating != null && <Badge tone="warning">Calibrated {r.calibratedRating.toFixed(1)} / 5</Badge>}</> : <span className="text-[11px] text-ink-400">Ratings not submitted yet</span>}{r.submittedAt && <span className="text-[11px] text-ink-400">Submitted {fmtDate(r.submittedAt)}</span>}</div>
                  {r.overall > 0 && <div className="mt-3 grid grid-cols-2 gap-3 text-xs"><div className="rounded-xl bg-emerald-50/70 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Strengths</p><p className="mt-1 leading-relaxed text-ink-700">{r.strengths || '—'}</p></div><div className="rounded-xl bg-amber-50/70 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-amber-700">Improvements</p><p className="mt-1 leading-relaxed text-ink-700">{r.improvements || '—'}</p></div></div>}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {canFill && <Button size="sm" icon={Star} onClick={() => openReview(r)}>{r.status === 'In Progress' ? 'Continue review' : 'Fill review'}</Button>}
                    {canAck && <Button size="sm" icon={CheckCircle2} onClick={() => { store.acknowledgeReview(r.id); toast('Review acknowledged. Thank you for the conversation.', 'success'); }}>Acknowledge</Button>}
                    {(isHr || isManager) && r.status === 'Submitted' && r.type !== 'Self' && <Button size="sm" variant="secondary" onClick={() => { setCalib(r); setCalibRating(r.calibratedRating ?? r.overall ?? 3); }}>Calibrate rating</Button>}
                  </div>
                </Card>
              ); })}
            </div>
          )}
          {isHr && activeCycle && visibleReviews.length > 0 && (
            <Card className="p-5">
              <h3 className="text-sm font-bold text-ink-900">Rating distribution & calibration</h3>
              <p className="mt-0.5 text-[11px] text-ink-500">Distribution of current (calibrated where available) ratings. Aim for a balanced curve instead of inflating all ratings.</p>
              <div className="mt-3 grid grid-cols-5 gap-2">{['1', '2', '3', '4', '5'].map((n) => { const count = visibleReviews.filter((r) => Math.round(r.calibratedRating ?? r.overall) === Number(n)).length; const pct = visibleReviews.length ? Math.round((count / visibleReviews.length) * 100) : 0; return <div key={n} className="rounded-xl border border-ink-100 p-3 text-center"><p className="font-display text-xl font-bold text-ink-900">{count}</p><p className="text-[10px] text-ink-500">{n} ★ · {pct}%</p></div>; })}</div>
            </Card>
          )}
        </div>
      )}

      {tab === 'feedback' && (
        <div className="grid gap-5 xl:grid-cols-3">
          <div className="space-y-4 xl:col-span-2">
            <div className="flex items-center justify-between"><h3 className="text-sm font-bold text-ink-900">Recognition & feedback wall</h3><Button size="sm" icon={Plus} onClick={() => setFbOpen(true)}>Give feedback</Button></div>
            {!visibleFeedback.length ? <EmptyState icon={MessageSquareHeart} title="No feedback yet" description="Share praise, recognition or constructive feedback with a colleague." /> : visibleFeedback.slice().sort((a, b) => b.date.localeCompare(a.date)).map((f) => { const from = empOf(f.fromId); const to = empOf(f.toId); const liked = !!me && f.likes.includes(me.id); return (
              <Card key={f.id} className="p-4">
                <div className="flex items-start gap-3"><Avatar employee={from} size="sm" /><div className="min-w-0 flex-1"><p className="text-xs text-ink-600"><b className="text-ink-900">{from ? fullName(from) : f.fromId}</b> → <b className="text-ink-900">{to ? fullName(to) : f.toId}</b> <span className="text-ink-400">· {fmtDate(f.date)}</span></p><div className="mt-1 flex flex-wrap gap-1.5"><Badge tone={f.type === 'Praise' ? 'success' : f.type === 'Recognition' ? 'purple' : 'warning'}>{f.type}</Badge>{f.visibility === 'Manager Only' && <Badge tone="neutral">Manager only</Badge>}</div><p className="mt-2 text-xs leading-relaxed text-ink-700">{f.message}</p><button onClick={() => { store.toggleFeedbackLike(f.id); }} className={cn('mt-2.5 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold transition', liked ? 'bg-rose-50 text-rose-600' : 'bg-ink-50 text-ink-500 hover:bg-ink-100')}>👏 {f.likes.length} {liked ? 'appreciated' : 'appreciate'}</button></div></div>
              </Card>
            ); })}
          </div>
          <div className="space-y-4">
            <div className="flex items-center justify-between"><h3 className="text-sm font-bold text-ink-900">1:1 meetings</h3>{canManage && <Button size="sm" variant="secondary" icon={Plus} onClick={() => { setOneForm({ id: '', employeeId: isHr ? '' : employees.find((e) => e.managerId === me?.id)?.id || '', date: todayISO(), agenda: '', notes: '' }); setOneOpen(true); }}>Schedule 1:1</Button>}</div>
            {!myO2O.length ? <Card className="p-5 text-xs text-ink-500">No 1:1 meetings yet. Managers can schedule recurring check-ins with agenda and action items.</Card> : myO2O.slice().sort((a, b) => b.date.localeCompare(a.date)).map((o) => { const emp = empOf(o.employeeId); const mgr = empOf(o.managerId); return (
              <Card key={o.id} className="p-4">
                <div className="flex items-start justify-between gap-2"><div><p className="text-xs font-bold text-ink-900">{emp ? fullName(emp) : o.employeeId} × {mgr ? fullName(mgr) : o.managerId}</p><p className="text-[11px] text-ink-500">{fmtDate(o.date)} · {o.status}</p></div><Badge tone={o.status === 'Completed' ? 'success' : 'info'}>{o.status}</Badge></div>
                <div className="mt-2.5 space-y-2"><div className="rounded-xl bg-ink-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Agenda</p><p className="mt-1 text-xs text-ink-700">{o.agenda}</p></div>{o.notes && <div className="rounded-xl border border-ink-100 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Notes</p><p className="mt-1 whitespace-pre-line text-xs text-ink-700">{o.notes}</p></div>}</div>
                <p className="mb-1.5 mt-3 text-[10px] font-bold uppercase tracking-wide text-ink-400">Action items</p>
                <div className="space-y-1.5">{o.actionItems.map((a) => <label key={a.id} className="flex items-start gap-2 text-xs text-ink-700"><input type="checkbox" checked={a.done} onChange={() => store.toggleOneOnOneAction(o.id, a.id)} className="mt-0.5 accent-brand-600" /><span className={a.done ? 'text-ink-400 line-through' : ''}>{a.text}{a.dueDate ? ` · due ${fmtDate(a.dueDate)}` : ''}</span></label>)}{!o.actionItems.length && <p className="text-[11px] text-ink-400">No action items yet.</p>}</div>
                {mgr?.id === me?.id || isHr ? <div className="mt-2.5 flex gap-1.5"><Input value={actionText[o.id] || ''} onChange={(e) => setActionText({ ...actionText, [o.id]: e.target.value })} placeholder="Add action item..." className="h-8 py-0 text-xs" /><Button size="xs" onClick={() => { const t = (actionText[o.id] || '').trim(); if (!t) return; store.addOneOnOneAction(o.id, t); setActionText({ ...actionText, [o.id]: '' }); toast('Action item added.', 'success'); }}>Add</Button></div> : null}
              </Card>
            ); })}
          </div>
        </div>
      )}

      {tab === 'surveys' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-ink-500">Pulse, engagement and eNPS surveys. Anonymous surveys never store who responded. eNPS = % promoters (9–10) − % detractors (0–6).</p>{canManage && <Button size="sm" icon={Plus} onClick={() => setSurveyOpen(true)}>Create survey</Button>}</div>
          {!surveys.length ? <EmptyState icon={MessageSquareHeart} title="No surveys yet" description="Create an anonymous pulse survey to measure engagement." /> : (
            <div className="grid gap-4 lg:grid-cols-2">
              {surveys.map((s) => { const score = enps(s); const particip = employees.length ? Math.round((s.responses.length / Math.max(1, s.audienceDept === 'all' ? employees.length : employees.filter((e) => e.departmentId === s.audienceDept).length)) * 100) : 0; const already = s.responses.length > 0 && s.responses.some((r) => (r as { employeeId?: string }).employeeId === me?.id); return (
                <Card key={s.id} className="p-5">
                  <div className="flex items-start justify-between gap-2"><div><div className="flex flex-wrap gap-1.5"><Badge tone={s.type === 'eNPS' ? 'purple' : s.type === 'Engagement' ? 'brand' : 'info'}>{s.type}</Badge><Badge tone={s.status === 'Active' ? 'success' : s.status === 'Draft' ? 'neutral' : 'info'}>{s.status}</Badge>{s.anonymous && <Badge tone="neutral">Anonymous</Badge>}</div><h3 className="mt-2 font-display text-base font-bold text-ink-900">{s.title}</h3><p className="mt-1 text-xs leading-relaxed text-ink-600">{s.description}</p></div>{score != null && <div className="shrink-0 text-center"><p className={cn('font-display text-2xl font-bold', score >= 30 ? 'text-emerald-600' : score >= 0 ? 'text-amber-600' : 'text-rose-600')}>{score > 0 ? '+' : ''}{score}</p><p className="text-[10px] text-ink-400">eNPS</p></div>}</div>
                  <p className="mt-3 text-[11px] text-ink-500">Closes {fmtDate(s.endDate)} · {s.audienceDept === 'all' ? 'All departments' : departments.find((d) => d.id === s.audienceDept)?.name} · {s.responses.length} responses ({particip}% participation)</p>
                  <div className="mt-2"><ProgressBar value={particip} /></div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {s.status === 'Active' && <Button size="sm" icon={MessageSquareHeart} onClick={() => openRespond(s)}>{already ? 'Respond again (demo)' : 'Take survey'}</Button>}
                    {canManage && s.status === 'Draft' && <Button size="sm" onClick={() => { store.changeSurveyStatus(s.id, 'Active'); toast('Survey is now active and visible to employees.', 'success'); }}>Activate survey</Button>}
                    {canManage && s.status === 'Active' && <Button size="sm" variant="secondary" onClick={() => { store.changeSurveyStatus(s.id, 'Closed'); toast('Survey closed. Results are now final.', 'info'); }}>Close survey</Button>}
                  </div>
                </Card>
              ); })}
            </div>
          )}
        </div>
      )}

      {tab === 'pip' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-ink-500">Structured, documented improvement plans with concerns, expectations, check-ins and outcomes. Use with HR guidance and fair process.</p>{canManage && <Button size="sm" icon={Plus} onClick={() => setPipOpen(true)}>Start improvement plan</Button>}</div>
          {!visiblePips.length ? <EmptyState icon={Flag} title="No improvement plans" description="PIPs are confidential development plans between the manager, employee and HR." /> : visiblePips.map((p: PIP) => { const e = empOf(p.employeeId); const mgr = empOf(p.managerId); return (
            <Card key={p.id} className="p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="flex items-center gap-3"><Avatar employee={e} size="md" /><div><p className="text-sm font-bold text-ink-900">{e ? fullName(e) : p.employeeId}</p><p className="text-[11px] text-ink-500">Manager {mgr ? fullName(mgr) : p.managerId} · {fmtDate(p.startDate)} → {fmtDate(p.endDate)}</p></div></div><Badge tone={p.status === 'Active' ? 'warning' : p.status === 'Closed - Met' ? 'success' : p.status === 'Extended' ? 'info' : 'danger'}>{p.status}</Badge></div>
              <div className="mt-3 grid gap-3 md:grid-cols-2"><div className="rounded-xl bg-rose-50/60 p-3.5"><p className="text-[10px] font-bold uppercase tracking-wide text-rose-700">Concerns</p><p className="mt-1 text-xs leading-relaxed text-ink-700">{p.concerns}</p></div><div className="rounded-xl bg-emerald-50/60 p-3.5"><p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Expectations</p><p className="mt-1 text-xs leading-relaxed text-ink-700">{p.expectations}</p></div></div>
              {p.checkIns.length > 0 && <div className="mt-3 rounded-xl border border-ink-100 p-3.5"><p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-ink-400">Check-ins</p>{p.checkIns.map((c, i) => <p key={i} className="mt-1 text-xs text-ink-700">• {c.note} <span className="text-[10px] text-ink-400">— {c.by}, {fmtDate(c.date)}</span></p>)}</div>}
              {canManage && p.status === 'Active' && <div className="mt-3 flex flex-wrap gap-2"><Button size="xs" variant="secondary" onClick={() => { store.updatePIPStatus(p.id, 'Extended', 'Timeline extended by 30 days to give more time for sustained improvement.'); toast('PIP extended by 30 days.', 'info'); }}>Extend</Button><Button size="xs" onClick={() => { store.updatePIPStatus(p.id, 'Closed - Met', 'Expectations met during the plan period. Closed successfully.'); toast('PIP closed — expectations met.', 'success'); }}>Close — met</Button><Button size="xs" variant="danger" onClick={() => { store.updatePIPStatus(p.id, 'Closed - Not Met', 'Expectations not met at the end of the plan period. HR to advise next steps.'); toast('PIP closed — not met. HR notified.', 'info'); }}>Close — not met</Button></div>}
            </Card>
          ); })}
        </div>
      )}

      <Modal open={goalOpen} onClose={() => setGoalOpen(false)} title={goalEdit ? 'Edit goal' : 'Add goal'} description="Use OKRs for aspirational outcomes and KPIs for ongoing metrics. Align to a parent goal to show cascade." size="lg" footer={<><Button variant="secondary" onClick={() => setGoalOpen(false)}>Cancel</Button><Button icon={Target} onClick={saveGoal}>{goalEdit ? 'Save changes' : 'Create goal'}</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Goal title" required className="sm:col-span-2"><Input value={goalForm.title} onChange={(e) => setGoalForm({ ...goalForm, title: e.target.value })} placeholder="e.g. Increase platform reliability to 99.95%" /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea className="min-h-[60px]" value={goalForm.description} onChange={(e) => setGoalForm({ ...goalForm, description: e.target.value })} placeholder="How will success be measured?" /></Field>
          <Field label="Type"><Select value={goalForm.type} onChange={(e) => setGoalForm({ ...goalForm, type: e.target.value as Goal['type'] })}><option>OKR</option><option>KPI</option></Select></Field>
          <Field label="Owner" required><Select value={goalForm.ownerId} onChange={(e) => setGoalForm({ ...goalForm, ownerId: e.target.value })} disabled={!canManage}>{employees.filter((e) => e.status !== 'Terminated' && (canManage ? true : e.id === me?.id)).map((e) => <option key={e.id} value={e.id}>{fullName(e)}</option>)}</Select></Field>
          <Field label="Align to parent goal"><Select value={goalForm.parentGoalId} onChange={(e) => setGoalForm({ ...goalForm, parentGoalId: e.target.value })}><option value="">No parent (top-level)</option>{goals.filter((g) => g.id !== goalEdit?.id).map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</Select></Field>
          <Field label="Cycle"><Select value={goalForm.cycle} onChange={(e) => setGoalForm({ ...goalForm, cycle: e.target.value })}>{['FY 2026-27', 'H1 FY 2026-27', 'H2 FY 2026-27', 'Q3 FY 2026-27', 'Q4 FY 2026-27'].map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Target" required><Input value={goalForm.target} onChange={(e) => setGoalForm({ ...goalForm, target: e.target.value })} placeholder="e.g. 99.95" /></Field>
          <Field label="Unit"><Select value={goalForm.unit} onChange={(e) => setGoalForm({ ...goalForm, unit: e.target.value })}>{['%', 'count', '₹', 'days', 'hrs', 'score'].map((u) => <option key={u}>{u}</option>)}</Select></Field>
          <Field label="Due date" required><Input type="date" value={goalForm.dueDate} onChange={(e) => setGoalForm({ ...goalForm, dueDate: e.target.value })} /></Field>
          <Field label="Weight (%)"><Input type="number" min={5} max={100} step={5} value={goalForm.weight} onChange={(e) => setGoalForm({ ...goalForm, weight: Number(e.target.value) })} /></Field>
        </div>
      </Modal>

      <Modal open={!!checkGoal} onClose={() => setCheckGoal(null)} title="Add goal check-in" description={checkGoal?.title} size="md" footer={<><Button variant="secondary" onClick={() => setCheckGoal(null)}>Cancel</Button><Button icon={TrendingUp} onClick={saveCheckIn}>Save check-in</Button></>}>
        <Field label={`Progress: ${checkForm.progress}%`}><input type="range" min={0} max={100} step={5} value={checkForm.progress} onChange={(e) => setCheckForm({ ...checkForm, progress: Number(e.target.value) })} className="w-full accent-brand-600" /></Field>
        <Field label="Progress note" required className="mt-4"><Textarea className="min-h-[80px]" value={checkForm.note} onChange={(e) => setCheckForm({ ...checkForm, note: e.target.value })} placeholder="What did you accomplish? Any blockers? What is next?" /></Field>
        <InfoBanner tone="info" className="mt-3">Progress updates automatically set the goal status: Completed at 100%, On Track at 70%+, At Risk at 40–69%, Off Track below 40% (unless already completed).</InfoBanner>
      </Modal>

      <Modal open={!!reviewEdit} onClose={() => setReviewEdit(null)} title={reviewEdit ? `${reviewEdit.type} review — ${empOf(reviewEdit.employeeId) ? fullName(empOf(reviewEdit.employeeId)!) : reviewEdit.employeeId}` : ''} description="Rate each competency from 1 (needs improvement) to 5 (outstanding). Your overall score is the average." size="lg" footer={<><Button variant="secondary" onClick={() => setReviewEdit(null)}>Cancel</Button><Button icon={Star} onClick={saveReview}>Submit review</Button></>}>
        <div className="space-y-3">
          {competencies.map((c) => (
            <div key={c.id} className="rounded-xl border border-ink-200 p-3.5"><div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-bold text-ink-800">{c.name} <span className="ml-1 rounded bg-ink-100 px-1.5 py-0.5 text-[10px] font-semibold text-ink-500">{c.category}</span></p><p className="mt-0.5 text-[11px] text-ink-500">{c.description}</p></div><div className="flex shrink-0 items-center gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => setRatings({ ...ratings, [c.id]: n })} className={cn('h-8 w-8 rounded-lg text-xs font-bold transition', ratings[c.id] >= n ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-500 hover:bg-ink-200')}>{n}</button>)}</div></div></div>
          ))}
          <Field label="Key strengths"><Textarea className="min-h-[70px]" value={reviewForm.strengths} onChange={(e) => setReviewForm({ ...reviewForm, strengths: e.target.value })} placeholder="What did this person do exceptionally well?" /></Field>
          <Field label="Areas for improvement"><Textarea className="min-h-[70px]" value={reviewForm.improvements} onChange={(e) => setReviewForm({ ...reviewForm, improvements: e.target.value })} placeholder="Specific, behavioural and development-focused feedback." /></Field>
          <p className="text-[11px] text-ink-500">Overall rating will be {((Object.values(ratings).reduce((a, b) => a + b, 0) || 0) / Math.max(1, Object.keys(ratings).length)).toFixed(1)} / 5.</p>
        </div>
      </Modal>

      <Modal open={!!calib} onClose={() => setCalib(null)} title="Calibrate rating" description={calib ? `${empOf(calib.employeeId) ? fullName(empOf(calib.employeeId)!) : calib.employeeId} · manager rating ${calib.overall.toFixed(1)}` : ''} size="md" footer={<><Button variant="secondary" onClick={() => setCalib(null)}>Cancel</Button><Button onClick={() => { if (calib) { store.calibrateReview(calib.id, calibRating); toast('Rating calibrated and audit-logged.', 'success'); setCalib(null); } }}>Save calibrated rating</Button></>}>
        <Field label={`Calibrated rating: ${calibRating.toFixed(1)} / 5`}><input type="range" min={1} max={5} step={0.5} value={calibRating} onChange={(e) => setCalibRating(Number(e.target.value))} className="w-full accent-brand-600" /></Field>
        <div className="mt-3 grid grid-cols-5 gap-1.5">{[1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((n) => <button key={n} onClick={() => setCalibRating(n)} className={cn('rounded-lg py-1.5 text-[11px] font-semibold', calibRating === n ? 'bg-brand-600 text-white' : 'bg-ink-50 text-ink-600 hover:bg-ink-100')}>{n}</button>)}</div>
        <InfoBanner tone="info" className="mt-4">Calibration aligns ratings across teams and reduces bias. The original manager rating is preserved and both values appear in the audit trail and reports.</InfoBanner>
      </Modal>

      <Modal open={cycleOpen} onClose={() => setCycleOpen(false)} title="New review cycle" description="Self and manager reviews are generated automatically for all eligible employees when the cycle is active." size="lg" footer={<><Button variant="secondary" onClick={() => setCycleOpen(false)}>Cancel</Button><Button icon={Plus} onClick={createCycle}>Create cycle</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Cycle name" required className="sm:col-span-2"><Input value={cycleForm.name} onChange={(e) => setCycleForm({ ...cycleForm, name: e.target.value })} placeholder="e.g. H2 FY 2026-27 Performance Review" /></Field>
          <Field label="Type"><Select value={cycleForm.type} onChange={(e) => setCycleForm({ ...cycleForm, type: e.target.value as ReviewCycle['type'] })}>{['Annual', 'Half-Yearly', 'Quarterly', 'Probation'].map((t) => <option key={t}>{t}</option>)}</Select></Field>
          <Field label="Due date"><Input type="date" value={cycleForm.dueDate} onChange={(e) => setCycleForm({ ...cycleForm, dueDate: e.target.value })} /></Field>
          <Field label="Cycle start"><Input type="date" value={cycleForm.startDate} onChange={(e) => setCycleForm({ ...cycleForm, startDate: e.target.value })} /></Field>
          <Field label="Cycle end"><Input type="date" value={cycleForm.endDate} onChange={(e) => setCycleForm({ ...cycleForm, endDate: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3 sm:col-span-2"><Toggle checked={cycleForm.includeSelf} onChange={(v) => setCycleForm({ ...cycleForm, includeSelf: v })} label="Self review" /><Toggle checked={cycleForm.includeManager} onChange={(v) => setCycleForm({ ...cycleForm, includeManager: v })} label="Manager review" /><Toggle checked={cycleForm.includePeer} onChange={(v) => setCycleForm({ ...cycleForm, includePeer: v })} label="Peer review (available)" /><Toggle checked={cycleForm.include360} onChange={(v) => setCycleForm({ ...cycleForm, include360: v })} label="360° feedback (available)" /></div>
        </div>
      </Modal>

      <Modal open={fbOpen} onClose={() => setFbOpen(false)} title="Give feedback" description="Recognition is public by default; constructive feedback can be kept manager-only." size="md" footer={<><Button variant="secondary" onClick={() => setFbOpen(false)}>Cancel</Button><Button icon={MessageSquareHeart} onClick={addFeedback}>Share feedback</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="To colleague" required className="sm:col-span-2"><Select value={fbForm.toId} onChange={(e) => setFbForm({ ...fbForm, toId: e.target.value })}><option value="">Select colleague</option>{employees.filter((e) => e.id !== me?.id && e.status !== 'Terminated').map((e) => <option key={e.id} value={e.id}>{fullName(e)} — {e.designation}</option>)}</Select></Field>
          <Field label="Type"><Select value={fbForm.type} onChange={(e) => setFbForm({ ...fbForm, type: e.target.value as typeof fbForm.type })}>{['Praise', 'Recognition', 'Constructive'].map((t) => <option key={t}>{t}</option>)}</Select></Field>
          <Field label="Visibility"><Select value={fbForm.visibility} onChange={(e) => setFbForm({ ...fbForm, visibility: e.target.value as typeof fbForm.visibility })}><option value="Public">Public — visible to everyone</option><option value="Manager Only">Manager only — private</option></Select></Field>
          <Field label="Message" required className="sm:col-span-2"><Textarea className="min-h-[90px]" value={fbForm.message} onChange={(e) => setFbForm({ ...fbForm, message: e.target.value })} placeholder="Be specific: what did they do and what was the impact?" /></Field>
        </div>
      </Modal>

      <Modal open={oneOpen} onClose={() => setOneOpen(false)} title="Schedule a 1:1" description="Set an agenda and capture notes and action items after the conversation." size="md" footer={<><Button variant="secondary" onClick={() => setOneOpen(false)}>Cancel</Button><Button icon={Plus} onClick={saveO2O}>Save 1:1</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Team member" required className="sm:col-span-2"><Select value={oneForm.employeeId} onChange={(e) => setOneForm({ ...oneForm, employeeId: e.target.value })}><option value="">Select team member</option>{employees.filter((e) => e.status !== 'Terminated' && (isHr ? true : e.managerId === me?.id)).map((e) => <option key={e.id} value={e.id}>{fullName(e)} — {e.designation}</option>)}</Select></Field>
          <Field label="Date" required><Input type="date" value={oneForm.date} onChange={(e) => setOneForm({ ...oneForm, date: e.target.value })} /></Field>
          <Field label="Agenda" required className="sm:col-span-2"><Textarea className="min-h-[60px]" value={oneForm.agenda} onChange={(e) => setOneForm({ ...oneForm, agenda: e.target.value })} placeholder="Topics: project updates, blockers, growth, wellbeing..." /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea className="min-h-[70px]" value={oneForm.notes} onChange={(e) => setOneForm({ ...oneForm, notes: e.target.value })} placeholder="Optional — captured during or after the meeting" /></Field>
        </div>
      </Modal>

      <Modal open={surveyOpen} onClose={() => setSurveyOpen(false)} title="Create survey" description="Every question is asked as an anonymous rating (1–5) by default. Prefix a question with “eNPS:” to make it a 0–10 recommendation scale, or “Text:” for open feedback." size="lg" footer={<><Button variant="secondary" onClick={() => setSurveyOpen(false)}>Cancel</Button><Button icon={Plus} onClick={createSurvey}>Create survey</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Survey title" required className="sm:col-span-2"><Input value={surveyForm.title} onChange={(e) => setSurveyForm({ ...surveyForm, title: e.target.value })} placeholder="e.g. Q3 Pulse Survey" /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea className="min-h-[60px]" value={surveyForm.description} onChange={(e) => setSurveyForm({ ...surveyForm, description: e.target.value })} placeholder="Why are you running this survey and how will results be used?" /></Field>
          <Field label="Type"><Select value={surveyForm.type} onChange={(e) => setSurveyForm({ ...surveyForm, type: e.target.value as Survey['type'] })}>{['Pulse', 'eNPS', 'Engagement'].map((t) => <option key={t}>{t}</option>)}</Select></Field>
          <Field label="Audience"><Select value={surveyForm.audienceDept} onChange={(e) => setSurveyForm({ ...surveyForm, audienceDept: e.target.value })}><option value="all">All departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
          <Field label="Closes on"><Input type="date" value={surveyForm.endDate} onChange={(e) => setSurveyForm({ ...surveyForm, endDate: e.target.value })} /></Field>
          <div className="flex items-end"><Toggle checked={surveyForm.anonymous} onChange={(v) => setSurveyForm({ ...surveyForm, anonymous: v })} label="Anonymous responses" description="Response identity is never stored." /></div>
          <Field label="Questions (one per line)" required className="sm:col-span-2" hint="Start with “eNPS:” for a 0–10 scale question or “Text:” for open text. Others are 1–5 ratings."><Textarea className="min-h-[120px]" value={surveyForm.questions} onChange={(e) => setSurveyForm({ ...surveyForm, questions: e.target.value })} /></Field>
        </div>
      </Modal>

      <Modal open={!!respondSurvey} onClose={() => setRespondSurvey(null)} title={respondSurvey?.title || ''} description={respondSurvey ? `${respondSurvey.anonymous ? 'Anonymous survey — your identity is not stored.' : 'Identified survey.'} Closes ${fmtDate(respondSurvey.endDate)}` : ''} size="lg" footer={<><Button variant="secondary" onClick={() => setRespondSurvey(null)}>Cancel</Button><Button icon={CheckCircle2} onClick={sendResponse}>Submit response</Button></>}>
        {respondSurvey && (
          <div className="space-y-4">
            {respondSurvey.questions.map((q) => { const isText = q.type === 'Text'; const isEnps = q.type === 'eNPS'; const val = answers[q.id]; return (
              <div key={q.id} className="rounded-xl border border-ink-200 p-4">
                <p className="text-xs font-bold text-ink-800">{q.text}</p>
                {isText ? <Textarea className="mt-2 min-h-[70px]" value={String(val || '')} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} placeholder="Share your thoughts..." /> : (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">{(isEnps ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [1, 2, 3, 4, 5]).map((n) => <button key={n} onClick={() => setAnswers({ ...answers, [q.id]: n })} className={cn('h-8 min-w-8 rounded-lg px-2 text-xs font-bold transition', Number(val) === n ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-600 hover:bg-ink-200')}>{n}</button>)}<span className="self-center pl-1 text-[10px] text-ink-400">{isEnps ? '0 = not at all likely · 10 = extremely likely' : '1 = strongly disagree · 5 = strongly agree'}</span></div>
                )}
              </div>
            ); })}
          </div>
        )}
      </Modal>

      <Modal open={pipOpen} onClose={() => setPipOpen(false)} title="Start performance improvement plan" description="Agree specific, measurable expectations and a review period. Share the plan with the employee and HR." size="lg" footer={<><Button variant="secondary" onClick={() => setPipOpen(false)}>Cancel</Button><Button icon={Flag} onClick={savePip}>Create plan</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Employee" required className="sm:col-span-2"><Select value={pipForm.employeeId} onChange={(e) => setPipForm({ ...pipForm, employeeId: e.target.value })}><option value="">Select employee</option>{employees.filter((e) => e.status !== 'Terminated' && (isHr ? true : teamIds.includes(e.id))).map((e) => <option key={e.id} value={e.id}>{fullName(e)} — {e.designation}</option>)}</Select></Field>
          <Field label="Start date" required><Input type="date" value={pipForm.startDate} onChange={(e) => setPipForm({ ...pipForm, startDate: e.target.value })} /></Field>
          <Field label="End date" required><Input type="date" value={pipForm.endDate} onChange={(e) => setPipForm({ ...pipForm, endDate: e.target.value })} /></Field>
          <Field label="Concerns (specific examples)" required className="sm:col-span-2"><Textarea className="min-h-[70px]" value={pipForm.concerns} onChange={(e) => setPipForm({ ...pipForm, concerns: e.target.value })} placeholder="What performance gaps were observed, with dates and impact?" /></Field>
          <Field label="Expectations & support" required className="sm:col-span-2"><Textarea className="min-h-[70px]" value={pipForm.expectations} onChange={(e) => setPipForm({ ...pipForm, expectations: e.target.value })} placeholder="Measurable outcomes, check-in cadence, training or coaching support." /></Field>
        </div>
      </Modal>
    </div>
  );
}
