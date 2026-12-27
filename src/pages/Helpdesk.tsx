import { useState } from 'react';
import { BookOpen, CheckCircle2, Clock, LifeBuoy, MessageSquareText, Plus, Send, Star } from 'lucide-react';
import { useAppStore } from '../store';
import type { HelpdeskTicket, KBArticle } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, SearchInput, Select, StatCard, Tabs, Textarea, toast } from '../components/ui';
import { cn, fmtDate, fullName, todayISO } from '../lib/utils';

const CATS: HelpdeskTicket['category'][] = ['Payroll', 'Leave', 'IT Access', 'Benefits', 'Documents', 'Policy', 'Other'];
const PRIORITIES: HelpdeskTicket['priority'][] = ['Low', 'Medium', 'High', 'Urgent'];
const STATUS_TONE: Record<HelpdeskTicket['status'], 'warning' | 'info' | 'success' | 'neutral'> = { Open: 'warning', 'In Progress': 'info', Resolved: 'success', Closed: 'neutral' };
const PRIORITY_TONE: Record<HelpdeskTicket['priority'], 'neutral' | 'info' | 'warning' | 'danger'> = { Low: 'neutral', Medium: 'info', High: 'warning', Urgent: 'danger' };

export default function Helpdesk() {
  const tickets = useAppStore((s) => s.tickets);
  const kb = useAppStore((s) => s.kbArticles);
  const employees = useAppStore((s) => s.employees);
  const accounts = useAppStore((s) => s.accounts);
  const session = useAppStore((s) => s.session);
  const createTicket = useAppStore((s) => s.createTicket);
  const replyTicket = useAppStore((s) => s.replyTicket);
  const updateStatus = useAppStore((s) => s.updateTicketStatus);
  const rateTicket = useAppStore((s) => s.rateTicket);
  const submitAnon = useAppStore((s) => s.submitAnonymousFeedback);
  const account = accounts.find((a) => a.id === session?.accountId);
  const me = employees.find((e) => e.id === account?.employeeId);
  const role = account?.role || 'employee';
  const isAgent = ['super_admin', 'hr_admin', 'payroll_officer'].includes(role);

  const [tab, setTab] = useState('tickets');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ subject: '', category: 'Payroll' as HelpdeskTicket['category'], priority: 'Medium' as HelpdeskTicket['priority'], description: '' });
  const [detailId, setDetailId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [internal, setInternal] = useState(false);
  const [kbOpen, setKbOpen] = useState<KBArticle | null>(null);
  const [anon, setAnon] = useState('');

  const visible = tickets.filter((t) => (isAgent ? true : t.requesterId === me?.id) || t.requesterId === me?.id).filter((t) => filter === 'all' || t.status === filter).filter((t) => !search.trim() || `${t.id} ${t.subject} ${t.category}`.toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const detail = tickets.find((t) => t.id === detailId) || null;
  const requester = detail ? employees.find((e) => e.id === detail.requesterId) : undefined;
  const openCount = tickets.filter((t) => ['Open', 'In Progress'].includes(t.status)).length;
  const breached = tickets.filter((t) => ['Open', 'In Progress'].includes(t.status) && new Date(t.slaDueAt).getTime() < Date.now()).length;
  const rated = tickets.filter((t) => t.rating);
  const avgRating = rated.length ? (rated.reduce((a, t) => a + (t.rating || 0), 0) / rated.length).toFixed(1) : '—';

  const submit = () => {
    if (!form.subject.trim() || !form.description.trim()) { toast('Add a subject and description.', 'error'); return; }
    const res = createTicket(form);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) { setNewOpen(false); setForm({ subject: '', category: 'Payroll', priority: 'Medium', description: '' }); setFilter('all'); if (res.id) setDetailId(res.id); }
  };

  const sendReply = () => {
    if (!detail || !reply.trim()) return;
    const res = replyTicket(detail.id, reply.trim(), internal && isAgent);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) { setReply(''); setInternal(false); }
  };

  return (
    <div>
      <PageHeader eyebrow="Engagement" title="HR helpdesk" subtitle="Raise and track tickets with SLA timers, conversation threads, internal notes, satisfaction ratings, a self-service knowledge base and anonymous feedback."
        actions={<Button icon={Plus} onClick={() => setNewOpen(true)}>New ticket</Button>} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Open tickets" value={openCount} icon={LifeBuoy} hint={isAgent ? 'All employees' : 'Raised by you'} tone="brand" />
        <StatCard label="SLA breached" value={breached} icon={Clock} hint="Open beyond their due time" tone={breached ? 'danger' : 'success'} />
        <StatCard label="Resolved / closed" value={tickets.filter((t) => ['Resolved', 'Closed'].includes(t.status)).length} icon={CheckCircle2} hint="Lifetime" tone="info" />
        <StatCard label="Average satisfaction" value={avgRating === '—' ? '—' : `${avgRating} / 5`} icon={Star} hint={`${rated.length} ratings received`} tone="purple" />
      </div>

      <Tabs className="mb-5" active={tab} onChange={setTab} tabs={[{ id: 'tickets', label: 'Tickets' }, { id: 'kb', label: `Knowledge base (${kb.length})` }, { id: 'feedback', label: 'Anonymous feedback' }]} />

      {tab === 'tickets' && (
        <div className="grid gap-5 xl:grid-cols-5">
          <Card className="overflow-hidden xl:col-span-2">
            <div className="space-y-2.5 border-b border-ink-100 p-4"><SearchInput value={search} onChange={setSearch} placeholder="Search tickets..." /><Select value={filter} onChange={(e) => setFilter(e.target.value)} className="h-9 w-full py-0 text-xs"><option value="all">All statuses</option>{['Open', 'In Progress', 'Resolved', 'Closed'].map((s) => <option key={s}>{s}</option>)}</Select></div>
            {!visible.length ? <EmptyState icon={LifeBuoy} title="No tickets found" description="Raise a ticket and the HR team will respond within SLA." action={<Button size="sm" onClick={() => setNewOpen(true)}>New ticket</Button>} /> : (
              <div className="max-h-[560px] divide-y divide-ink-100 overflow-auto">
                {visible.map((t) => {
                  const overdue = ['Open', 'In Progress'].includes(t.status) && new Date(t.slaDueAt).getTime() < Date.now();
                  return (
                    <button key={t.id} onClick={() => { setDetailId(t.id); setReply(''); setInternal(false); }} className={cn('w-full p-4 text-left transition hover:bg-ink-50/60', detailId === t.id && 'bg-brand-50/50')}>
                      <div className="flex items-start justify-between gap-2"><p className="text-xs font-bold text-ink-900">{t.id} · {t.subject}</p><Badge tone={STATUS_TONE[t.status]}>{t.status}</Badge></div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-ink-500">{t.description}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5"><Badge tone="neutral">{t.category}</Badge><Badge tone={PRIORITY_TONE[t.priority]}>{t.priority}</Badge>{overdue && <Badge tone="danger">SLA overdue</Badge>}{t.rating && <Badge tone="success">★ {t.rating}</Badge>}</div>
                      <p className="mt-1.5 text-[10px] text-ink-400">Opened {fmtDate(t.createdAt)} · SLA due {fmtDate(t.slaDueAt)} · {t.replies.length} repl{t.replies.length === 1 ? 'y' : 'ies'}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          <Card className="overflow-hidden xl:col-span-3">
            {!detail ? (
              <EmptyState icon={MessageSquareText} title="Select a ticket to view the conversation" description="See full details, reply to the requester, update status and track SLA." />
            ) : (
              <>
                <div className="flex flex-col gap-3 border-b border-ink-100 p-5 sm:flex-row sm:items-start sm:justify-between">
                  <div><p className="text-[11px] font-bold uppercase tracking-wide text-ink-400">{detail.id} · {detail.category}</p><h3 className="mt-1 font-display text-lg font-bold text-ink-900">{detail.subject}</h3><p className="mt-1 text-[11px] text-ink-500">Raised by {requester ? fullName(requester) : detail.requesterId} on {fmtDate(detail.createdAt)} · SLA due {fmtDate(detail.slaDueAt)}</p></div>
                  <div className="flex flex-wrap items-center gap-2"><Badge tone={PRIORITY_TONE[detail.priority]}>{detail.priority}</Badge>{isAgent ? <Select value={detail.status} onChange={(e) => { updateStatus(detail.id, e.target.value as HelpdeskTicket['status']); toast(`Ticket marked ${e.target.value}. Requester notified.`, 'success'); }} className="h-9 w-auto py-0 text-xs">{['Open', 'In Progress', 'Resolved', 'Closed'].map((s) => <option key={s}>{s}</option>)}</Select> : <Badge tone={STATUS_TONE[detail.status]}>{detail.status}</Badge>}</div>
                </div>
                <div className="max-h-[360px] space-y-3 overflow-auto p-5">
                  <div className="rounded-xl rounded-tl-sm bg-ink-100 p-3.5"><p className="text-[11px] font-bold text-ink-700">{requester ? fullName(requester) : 'Requester'} <span className="font-normal text-ink-400">· {fmtDate(detail.createdAt)}</span></p><p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-ink-700">{detail.description}</p></div>
                  {detail.replies.map((r) => { const author = employees.find((e) => e.id === r.authorId); return (
                    <div key={r.id} className={cn('rounded-xl border p-3.5', r.internal ? 'border-amber-200 bg-amber-50/60' : r.authorId === detail.requesterId ? 'rounded-tl-sm border-ink-200 bg-ink-50' : 'rounded-tr-sm border-brand-200 bg-brand-50/60')}>
                      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-[11px] font-bold text-ink-700">{r.internal ? 'Internal note' : author ? fullName(author) : r.authorId === detail.requesterId ? (requester ? fullName(requester) : 'Requester') : 'Support team'} <span className="font-normal text-ink-400">· {fmtDate(r.at)}</span></p>{r.internal && <Badge tone="warning">Not visible to requester</Badge>}</div>
                      <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-ink-700">{r.message}</p>
                    </div>
                  ); })}
                  {!detail.replies.length && <p className="text-center text-xs text-ink-400">No replies yet.</p>}
                </div>
                <div className="border-t border-ink-100 p-4">
                  <Textarea className="min-h-[70px]" value={reply} onChange={(e) => setReply(e.target.value)} placeholder={isAgent ? 'Write a reply to the requester...' : 'Add more information or reply...'} />
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    {isAgent ? <label className="flex items-center gap-2 text-[11px] text-ink-600"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} className="accent-brand-600" /> Internal note (hidden from requester)</label> : <span />}
                    <Button size="sm" icon={Send} onClick={sendReply} disabled={!reply.trim()}>Send reply</Button>
                  </div>
                  {detail.status === 'Resolved' && detail.requesterId === me?.id && !detail.rating && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800"><span className="font-semibold">Was your issue resolved?</span>{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => { rateTicket(detail.id, n); toast(`Thanks for rating ${n}/5.`, 'success'); }} className="rounded-lg bg-white px-2 py-1 font-bold text-amber-600 shadow-sm hover:bg-amber-50">★ {n}</button>)}</div>
                  )}
                  {detail.rating && <p className="mt-2 text-[11px] text-ink-500">Rated ★ {detail.rating}/5 by the requester.</p>}
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      {tab === 'kb' && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {kb.map((a) => (
            <Card key={a.id} className="flex flex-col p-5">
              <Badge tone="neutral">{a.category}</Badge>
              <h3 className="mt-2 font-display text-base font-bold text-ink-900">{a.title}</h3>
              <p className="mt-1 line-clamp-3 flex-1 text-xs leading-relaxed text-ink-600">{a.content}</p>
              <div className="mt-3 flex items-center justify-between border-t border-ink-100 pt-3 text-[11px] text-ink-400"><span>{a.views} views · {a.helpful} found helpful</span><Button size="xs" variant="secondary" icon={BookOpen} onClick={() => setKbOpen(a)}>Read article</Button></div>
            </Card>
          ))}
        </div>
      )}

      {tab === 'feedback' && (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card className="p-5">
            <h3 className="font-display text-base font-bold text-ink-900">Share anonymous feedback</h3>
            <p className="mt-1 text-xs leading-relaxed text-ink-500">Your name is never stored with this message. Use it for sensitive concerns, culture issues or ideas for HR. For POSH or whistleblower cases use Compliance → Restricted cases instead.</p>
            <Textarea className="mt-4 min-h-[130px]" value={anon} onChange={(e) => setAnon(e.target.value)} placeholder="Write your feedback or concern..." />
            <Button className="mt-3" icon={Send} disabled={!anon.trim()} onClick={() => { const r = submitAnon(anon.trim()); toast(r.message, r.ok ? 'success' : 'error'); if (r.ok) setAnon(''); }}>Submit anonymously</Button>
            <InfoBanner tone="info" className="mt-4">Submissions are visible only to HR Admin and Super Admin and are never linked to your profile.</InfoBanner>
          </Card>
          <Card className="p-5">
            <h3 className="font-display text-base font-bold text-ink-900">How we handle tickets</h3>
            <div className="mt-4 space-y-3">
              {([['Urgent', '4 business hours', 'Payroll failures, access lockouts, safety'], ['High', '8 business hours', 'Salary or leave errors affecting pay'], ['Medium', '24 business hours', 'Benefits, documents, policy questions'], ['Low', '48 business hours', 'General queries and suggestions']] as [string, string, string][]).map(([p, sla, ex]) => (
                <div key={p} className="flex items-start gap-3 rounded-xl border border-ink-100 p-3.5"><Badge tone={PRIORITY_TONE[p as HelpdeskTicket['priority']]}>{p}</Badge><div><p className="text-xs font-bold text-ink-800">Response SLA: {sla}</p><p className="text-[11px] text-ink-500">{ex}</p></div></div>
              ))}
            </div>
          </Card>
        </div>
      )}

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Raise a helpdesk ticket" description="Tickets are assigned to the right team and get an SLA timer based on priority." size="lg" footer={<><Button variant="secondary" onClick={() => setNewOpen(false)}>Cancel</Button><Button icon={Plus} onClick={submit}>Submit ticket</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Subject" required className="sm:col-span-2"><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="e.g. TDS not deducted correctly in March payslip" /></Field>
          <Field label="Category" required><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as HelpdeskTicket['category'] })}>{CATS.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Priority" required><Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as HelpdeskTicket['priority'] })}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</Select></Field>
          <Field label="Describe your issue" required className="sm:col-span-2"><Textarea className="min-h-[110px]" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Share dates, amounts, employee IDs and screenshots references so we can help faster." /></Field>
        </div>
      </Modal>

      <Modal open={!!kbOpen} onClose={() => setKbOpen(null)} title={kbOpen?.title || ''} description={kbOpen ? `${kbOpen.category} · ${kbOpen.views} views` : ''} size="lg" footer={<Button onClick={() => setKbOpen(null)}>Close</Button>}>
        {kbOpen && <p className="whitespace-pre-line text-sm leading-relaxed text-ink-700">{kbOpen.content}</p>}
      </Modal>
    </div>
  );
}
