import { useRef, useState } from 'react';
import { Bot, Send, Sparkles, User } from 'lucide-react';
import { useAppStore } from '../store';
import { Badge, Button, Card, PageHeader, Textarea, toast } from '../components/ui';
import { downloadText } from '../lib/exports';
import { cn, fmtDate, fullName, inr, tenureYears, todayISO } from '../lib/utils';

interface Msg { id: number; from: 'user' | 'nova'; text: string; chips?: string[] }

const SUGGESTIONS = ['Give me a headcount summary by department', 'What is our attrition rate and who is at risk?', 'Summarise the latest payroll run', 'How many leave days do I have left?', 'What is the leave policy for sick leave?', 'Show the hiring pipeline', 'Who is absent or late today?', 'Draft a job description for a Product Designer', 'Draft a welcome email for a new joiner', 'Draft an appreciation message for my team'];

export default function Assistant() {
  const store = useAppStore();
  const [messages, setMessages] = useState<Msg[]>([
    { id: 1, from: 'nova', text: "Hi! I'm Nova AI, your HR assistant. I answer from the live data in this demo workspace and from the policy library — with no external AI service. Try a question below or type your own.", chips: SUGGESTIONS.slice(0, 5) },
  ]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const answer = (raw: string): string => {
    const q = raw.toLowerCase().trim();
    const s = store;
    const employees = s.employees; const active = employees.filter((e) => e.status !== 'Terminated');
    const me = employees.find((e) => e.id === s.accounts.find((a) => a.id === s.session?.accountId)?.employeeId);
    const role = s.accounts.find((a) => a.id === s.session?.accountId)?.role || 'employee';

    // Draft generation intents
    if (q.includes('draft') || q.includes('write') || q.includes('compose')) {
      if (q.includes('job description') || q.includes('jd') || q.includes('job posting')) {
        const roleMatch = ['product designer', 'software engineer', 'data analyst', 'hr', 'sales', 'marketing', 'manager', 'recruiter'].find((r) => q.includes(r)) || 'the role';
        const title = roleMatch === 'the role' ? 'the role' : roleMatch.replace(/\b\w/g, (c) => c.toUpperCase());
        return `Here is a draft job description for ${title}. Copy it, adjust the details, and attach it to a requisition in Recruitment.\n\n— — —\nJob Title: ${title}\nLocation: Bengaluru / Hybrid (adjust as needed)\nExperience: 2–5 years\n\nAbout NovaOrbit Technologies\nWe build modern software that helps people work better. We value ownership, curiosity and kindness.\n\nWhat you will do\n• Own end-to-end outcomes for ${title.toLowerCase()} projects\n• Collaborate with cross-functional partners across product, design and engineering\n• Bring clear thinking, strong craft and measurable impact\n\nWhat we look for\n• Relevant experience in a similar role\n• Strong communication and stakeholder skills\n• Ability to work independently and raise the bar for quality\n\nWhy join us\n• Learning budget, comprehensive health cover and flexible work\n• Regular feedback, transparent career paths and real ownership\n\n— — —\nTip: align the salary band with the requisition budget before publishing.`;
      }
      if (q.includes('welcome') || q.includes('onboarding email')) {
        return `Draft welcome email for a new joiner:\n\nSubject: Welcome to NovaOrbit Technologies, {{first_name}}!\n\nHi {{first_name}},\n\nWe are delighted to welcome you to the NovaOrbit team. Your joining date is {{joining_date}} and your buddy will be {{buddy_name}}.\n\nOn day one, HR will greet you at {{location}} at 10:00 AM. Please bring a valid photo ID. Your laptop and work email will be ready with IT.\n\nBefore you join, complete your onboarding tasks in NovaHR My Workspace — documents, policy acknowledgements and e-signatures. Reply to this email if you have any questions.\n\nWe are looking forward to working with you!\n\nWarm regards,\nPeople Team, NovaOrbit Technologies`;
      }
      if (q.includes('appreciation') || q.includes('praise') || q.includes('recognise') || q.includes('recognize')) {
        return `Appreciation message you can share with your team:\n\n“Thank you, team, for the effort and care you brought to this quarter. Your ownership on the recent deliverables — and the way you supported each other under pressure — did not go unnoticed. I really appreciate how you combine high standards with kindness. Keep it up!”\n\nTip: make it specific by naming a project or behaviour in the Performance → Feedback wall with the type “Recognition”.`;
      }
      if (q.includes('email')) {
        return `Here is a clean email draft you can adapt:\n\nSubject: {{subject}}\n\nHi {{name}},\n\nI hope you are doing well. I am writing about {{topic}}.\n\n{{Two or three concise paragraphs: context, key points, what you need from the reader, and a clear timeline.}}\n\nPlease let me know if you have any questions or would like to discuss.\n\nBest regards,\n{{your_name}}`;
      }
    }

    // Policy search
    if (q.includes('policy') || q.includes('policies')) {
      const stop = new Set(['what', 'is', 'the', 'for', 'policy', 'policies', 'how', 'many', 'days', 'do', 'i', 'have', 'about', 'on']);
      const words = q.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !stop.has(w));
      let best = s.policies[0]; let bestScore = -1;
      s.policies.forEach((p) => { const hay = (p.title + ' ' + p.content + ' ' + p.category).toLowerCase(); const score = words.reduce((a, w) => a + (hay.includes(w) ? 1 : 0), 0); if (score > bestScore) { bestScore = score; best = p; } });
      if (best && bestScore > 0) {
        const excerpt = best.content.split('\n').filter(Boolean).slice(0, 3).join(' ').slice(0, 520);
        const acked = me && best.ackedBy.includes(me.id);
        return `From the policy library — ${best.title} (v${best.version}, effective ${fmtDate(best.effectiveDate)}, category ${best.category}):\n\n“${excerpt}${best.content.length > 520 ? '…' : ''}”\n\n${best.requiresAck ? (acked ? 'You have already acknowledged this policy. ✓' : 'You have not acknowledged this policy yet — open Announcements → Policy library to read and acknowledge it.') : 'This policy does not require acknowledgement.'}\n\nFor an exception, please confirm with HR rather than relying on this summary.`;
      }
      return 'I could not find a matching policy. The library currently contains: ' + s.policies.map((p) => p.title).join(', ') + '. Try naming the topic, e.g. “What is the leave policy for sick leave?”';
    }

    // Leave balance
    if (q.includes('leave') && (q.includes('my') || q.includes('balance') || q.includes('left') || q.includes('remaining') || q.includes('how many')) && !q.includes('policy')) {
      if (!me) return 'I could not find your employee profile. Please sign in with an employee-linked account.';
      const yr = new Date().getFullYear();
      const bals = s.leaveBalances.filter((b) => b.employeeId === me.id && b.year === yr);
      const lines = bals.map((b) => { const lt = s.leaveTypes.find((t) => t.id === b.leaveTypeId); const avail = Math.max(0, b.accrued + b.carriedForward + b.adjustment - b.used); return `• ${lt?.name}: ${avail.toFixed(1)} days available (accrued ${b.accrued}, used ${b.used})`; });
      const pending = s.leaveRequests.filter((l) => l.employeeId === me.id && ['Pending Manager', 'Pending HR'].includes(l.status)).length;
      return `${fullName(me)}, here are your leave balances for ${yr}:\n\n${lines.join('\n')}\n\nYou also have ${pending} pending leave request(s). To apply, open Leave → Apply for leave. Balances update as soon as HR or your manager approves.`;
    }

    // Headcount / diversity
    if (q.includes('headcount') || q.includes('how many employees') || q.includes('employee count') || q.includes('diversity') || q.includes('gender')) {
      const byDept = s.departments.map((d) => ({ d, n: active.filter((e) => e.departmentId === d.id).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
      const female = active.filter((e) => e.gender === 'Female').length;
      const remote = active.filter((e) => e.workMode === 'Remote').length;
      const newJoiners = active.filter((e) => tenureYears(e.joinDate) < 1).length;
      return `Headcount snapshot (${fmtDate(todayISO())}):\n• Total employees: ${employees.length} · Active: ${active.length} · Exited: ${employees.length - active.length}\n• On probation: ${active.filter((e) => e.status === 'Probation').length} · In notice period: ${active.filter((e) => e.status === 'Notice Period').length}\n• Women in workforce: ${female} (${active.length ? Math.round((female / active.length) * 100) : 0}%) · Remote: ${remote} · Joined in last 12 months: ${newJoiners}\n\nBy department:\n${byDept.map((x) => `• ${x.d.name}: ${x.n}`).join('\n')}\n\nFor full charts and attrition by department, open Analytics → Workforce.`;
    }

    // Attrition / risk
    if (q.includes('attrition') || q.includes('risk') || q.includes('retention') || q.includes('resign')) {
      const term = employees.filter((e) => e.status === 'Terminated');
      const notice = active.filter((e) => e.status === 'Notice Period');
      const rate = employees.length ? (term.length / employees.length) * 100 : 0;
      const exits = s.offboardingRecords.filter((r) => r.exitInterview);
      const reasons = exits.filter((r) => r.exitInterview).map((r) => r.exitInterview!.reasonCategory);
      const topReason = reasons.length ? Object.entries(reasons.reduce<Record<string, number>>((a, r) => { a[r] = (a[r] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1])[0][0] : null;
      return `Attrition snapshot:\n• Attrition rate: ${rate.toFixed(1)}% (${term.length} exited of ${employees.length} employees ever on record)\n• Currently in notice period: ${notice.length}${notice.length ? ' — ' + notice.map((e) => `${fullName(e)} (${e.departmentId})`).join(', ') : ''}\n• Top exit-interview reason: ${topReason || 'not enough interview data'}\n\nAttrition-risk watchlist is an explainable, rule-based score from attendance patterns, tenure band, performance ratings and learning participation, available in Analytics → Attrition-risk watchlist. It highlights conversations to have — not decisions. Managers should pair it with 1:1s and stay interviews.`;
    }

    // Payroll
    if (q.includes('payroll') || q.includes('salary cost') || q.includes('payslip') || q.includes('ctc')) {
      if (!['super_admin', 'hr_admin', 'payroll_officer', 'executive', 'auditor'].includes(role)) return 'Payroll cost details are available to HR Admin, Payroll Officer, Executive, Auditor and Super Admin only. You can view your own payslips in My Workspace → Pay & documents.';
      const latest = s.payrollRuns.slice().sort((a, b) => b.month.localeCompare(a.month))[0];
      if (!latest) return 'No payroll runs exist yet. A Payroll Officer can create one from Payroll → Payroll runs.';
      const pendingClaims = s.expenseClaims.filter((c) => c.status === 'Approved' && !c.paidInRunId);
      return `Latest payroll run — ${latest.periodLabel} (${latest.id}):\n• Status: ${latest.status}${latest.submittedBy ? ` · submitted by ${latest.submittedBy}` : ''}${latest.approvedBy ? ` · approved by ${latest.approvedBy}` : ''}\n• Employees: ${latest.employeeCount} · Gross: ${inr(latest.totalGross)} · Deductions: ${inr(latest.totalDeductions)}\n• Net payable: ${inr(latest.totalNet)} · Total employer cost: ${inr(latest.totalEmployerCost)}\n• Cutoff ${fmtDate(latest.cutoffDate)} · pay date ${fmtDate(latest.payDate)}\n• Approved reimbursements awaiting payout: ${pendingClaims.length} claims worth ${inr(pendingClaims.reduce((a, c) => a + c.amount, 0))}\n\nNext step: ${latest.status === 'Draft' ? 'Payroll Officer submits for approval.' : latest.status === 'Pending Approval' ? 'An HR Admin, Executive or Super Admin (not the submitter) approves.' : latest.status === 'Approved' ? 'Payroll Officer locks and publishes payslips.' : 'Published — employees can download payslips from My Workspace.'}`;
    }

    // Hiring
    if (q.includes('hiring') || q.includes('pipeline') || q.includes('candidate') || q.includes('recruit') || q.includes('requisition') || q.includes('offer')) {
      const stages = s.recruitmentStages.map((st) => `${st}: ${s.candidates.filter((c) => c.stage === st).length}`).join(' · ');
      const openReqs = s.requisitions.filter((r) => ['Open', 'Approved'].includes(r.status));
      const pendingOffers = s.offers.filter((o) => ['Sent', 'Pending Approval', 'Draft'].includes(o.status));
      const interviews = s.interviews.filter((i) => i.status === 'Scheduled');
      return `Hiring pipeline:\n• Candidates (${s.candidates.length}): ${stages}\n• Open / approved requisitions: ${openReqs.length}${openReqs.length ? ' — ' + openReqs.map((r) => `${r.title} (${r.departmentId.replace('DEPT-', '')}, ${r.openings} opening${r.openings === 1 ? '' : 's'})`).join('; ') : ''}\n• Requisitions awaiting approval: ${s.requisitions.filter((r) => r.status === 'Pending Approval').length}\n• Scheduled interviews: ${interviews.length} · Offers in flight: ${pendingOffers.length}${pendingOffers.length ? ' (' + pendingOffers.map((o) => `${o.id} ${o.status}`).join(', ') + ')' : ''}\n\nGo to Recruitment to move candidates, schedule interviews, approve offers or convert an accepted offer into an employee.`;
    }

    // Attendance today
    if (q.includes('absent') || q.includes('late') || q.includes('attendance today') || q.includes('who is in') || q.includes('present today')) {
      const today = todayISO();
      const recs = s.attendance.filter((a) => a.date === today);
      if (role === 'employee') { const my = recs.filter((a) => a.employeeId === me?.id); return !my.length ? 'You have not clocked in today. Open Attendance → Overview to clock in.' : `Today (${fmtDate(today)}) you are marked ${my[0].status}${my[0].punchIn ? `, punch in ${my[0].punchIn}` : ''}${my[0].punchOut ? `, punch out ${my[0].punchOut}` : ''}. Your full history is in Attendance → Overview.`; }
      const scopeIds = role === 'manager' ? new Set([me?.id, ...employees.filter((e) => e.managerId === me?.id).map((e) => e.id)]) : null;
      const scoped = scopeIds ? recs.filter((a) => scopeIds.has(a.employeeId)) : recs;
      const late = scoped.filter((a) => a.flags.includes('Late')); const absent = scoped.filter((a) => a.status === 'Absent');
      return `Attendance for ${fmtDate(today)} (${role === 'manager' ? 'your team' : 'company-wide'}):\n• Records: ${scoped.length} · Present: ${scoped.filter((a) => ['Present', 'Regularized', 'Half Day'].includes(a.status)).length} · Remote: ${scoped.filter((a) => a.status === 'Remote').length} · On leave: ${scoped.filter((a) => a.status === 'On Leave').length} · Absent: ${absent.length} · Late: ${late.length}\n${late.length ? '• Late arrivals: ' + late.slice(0, 5).map((a) => { const e = employees.find((x) => x.id === a.employeeId); return e ? fullName(e) : a.employeeId; }).join(', ') : ''}\n\nUse Attendance → Reports for daily registers and exception exports.`;
    }

    // My goals / reviews
    if (q.includes('goal') || q.includes('okr') || q.includes('review') || q.includes('performance')) {
      const myGoals = s.goals.filter((g) => g.ownerId === me?.id); const avg = myGoals.length ? Math.round(myGoals.reduce((a, g) => a + g.progress, 0) / myGoals.length) : 0;
      const myReviews = s.reviews.filter((r) => (r.employeeId === me?.id || r.reviewerId === me?.id) && r.status !== 'Acknowledged');
      return `Performance snapshot for you:\n• Active goals: ${myGoals.filter((g) => g.status !== 'Completed').length} of ${myGoals.length} · average progress ${avg}%\n• At-risk goals: ${myGoals.filter((g) => ['At Risk', 'Off Track'].includes(g.status)).length}\n• Open reviews: ${myReviews.length}${myReviews.length ? ' — ' + myReviews.map((r) => `${r.type} for ${r.employeeId === me?.id ? 'you' : r.employeeId} (${r.status})`).join('; ') : ''}\n\nOpen Performance to add check-ins, complete reviews or acknowledge feedback.`;
    }

    if (q.includes('help') || q.includes('what can you do') || q.includes('capabilities')) {
      return 'I can help with:\n• People data: headcount, diversity, attendance today, leave balances\n• Trends: attrition, risk watchlist, hiring funnel, payroll cost\n• Policies: search the policy library and tell you what needs acknowledgement\n• Drafting: job descriptions, welcome emails, appreciation notes and general emails\n• Navigation: tell me what you want to do and I will point you to the module\n\nI only see data your role is allowed to access (for example, payroll costs are hidden from Employee and Manager roles).';
    }

    return `I don't have a specific answer for that yet. I work best with questions about: headcount and departments, attrition and risk, payroll, your leave balance, attendance today, the hiring pipeline, policies, goals and reviews — or ask me to draft a job description, welcome email or appreciation message.\n\nTry: “Give me a headcount summary by department” or “What is the leave policy for sick leave?”`;
  };

  const send = (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || typing) return;
    const userMsg: Msg = { id: Date.now(), from: 'user', text: content };
    setMessages((m) => [...m, userMsg]); setInput(''); setTyping(true);
    window.setTimeout(() => {
      let reply: string;
      try { reply = answer(content); } catch { reply = 'Something went wrong while looking that up. Please try rephrasing your question.'; }
      setMessages((m) => [...m, { id: Date.now() + 1, from: 'nova', text: reply, chips: SUGGESTIONS.slice(0, 4) }]);
      setTyping(false);
      window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    }, 450);
  };

  return (
    <div className="flex flex-col">
      <PageHeader eyebrow="Workspace" title="Nova AI assistant" subtitle="Ask questions about your people data and policies, or draft HR content. Grounded in this workspace and rule-based — no external AI service is called and answers respect your role's data access."
        actions={<Badge tone="purple"><Sparkles className="h-3 w-3" /> Rule-based · private</Badge>} />

      <Card className="flex min-h-[560px] flex-col overflow-hidden">
        <div className="flex-1 space-y-4 overflow-auto bg-gradient-to-b from-ink-50/50 to-white p-4 sm:p-6" style={{ maxHeight: '62vh' }}>
          {messages.map((m) => (
            <div key={m.id} className={cn('flex gap-3', m.from === 'user' ? 'justify-end' : 'justify-start')}>
              {m.from === 'nova' && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 text-white shadow-sm"><Bot className="h-4 w-4" /></span>}
              <div className={cn('max-w-[85%] sm:max-w-[72%]', m.from === 'user' && 'flex flex-col items-end')}>
                <div className={cn('whitespace-pre-line rounded-2xl px-4 py-3 text-[13px] leading-relaxed shadow-sm', m.from === 'user' ? 'rounded-tr-sm bg-ink-900 text-white' : 'rounded-tl-sm border border-ink-200 bg-white text-ink-700')}>{m.text}</div>
                {m.from === 'nova' && m.chips && m.chips.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">{m.chips.map((c) => <button key={c} onClick={() => send(c)} className="rounded-full border border-ink-200 bg-white px-2.5 py-1 text-[11px] font-medium text-ink-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700">{c}</button>)}</div>
                )}
                {m.from === 'nova' && m.text.startsWith('Here is a draft') && <button className="mt-1.5 text-[11px] font-semibold text-brand-600 hover:underline" onClick={() => { downloadText('nova_ai_draft.txt', m.text); toast('Draft downloaded as text file.', 'success'); }}>Download draft as .txt</button>}
              </div>
              {m.from === 'user' && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ink-200 text-ink-600"><User className="h-4 w-4" /></span>}
            </div>
          ))}
          {typing && <div className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 text-white"><Bot className="h-4 w-4" /></span><div className="flex items-center gap-1 rounded-2xl rounded-tl-sm border border-ink-200 bg-white px-4 py-3"><span className="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-400" /><span className="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-400 [animation-delay:120ms]" /><span className="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-400 [animation-delay:240ms]" /></div></div>}
          <div ref={endRef} />
        </div>
        <div className="border-t border-ink-100 bg-white p-3 sm:p-4">
          <div className="mb-2.5 flex gap-2 overflow-x-auto pb-1">{SUGGESTIONS.slice(5).map((sug) => <button key={sug} onClick={() => send(sug)} disabled={typing} className="shrink-0 rounded-full border border-ink-200 px-3 py-1.5 text-[11px] font-medium text-ink-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50">{sug}</button>)}</div>
          <div className="flex items-end gap-2">
            <Textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} className="min-h-[46px] flex-1 resize-none py-2.5" placeholder="Ask about headcount, payroll, policies, leave... or say “Draft a job description for a Data Analyst”" rows={1} />
            <Button icon={Send} onClick={() => send()} disabled={!input.trim() || typing} className="h-[46px] shrink-0">Send</Button>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-ink-400">Nova AI is a rule-based demo assistant. It reads only the data in this browser and never sends your question to an external service. Verify important answers before acting.</p>
        </div>
      </Card>
    </div>
  );
}
