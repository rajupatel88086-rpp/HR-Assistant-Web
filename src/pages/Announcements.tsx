import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, Check, Megaphone, Pin, Plus, Search, ThumbsUp } from 'lucide-react';
import { useAppStore } from '../store';
import type { Announcement, PolicyDoc } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, SearchInput, Select, StatCard, Tabs, Textarea, Toggle, toast } from '../components/ui';
import { cn, fmtDate, fullName, todayISO } from '../lib/utils';

const CAT_TONE: Record<string, 'brand' | 'info' | 'purple' | 'warning' | 'danger' | 'success'> = { Company: 'brand', HR: 'info', Event: 'purple', Celebration: 'success', Alert: 'danger' };
const REACTIONS = ['👍', '❤️', '🎉', '👏'];
const POLICY_CATS: PolicyDoc['category'][] = ['HR', 'Finance', 'IT Security', 'Compliance', 'Workplace'];

export default function Announcements() {
  const [params, setParams] = useSearchParams();
  const announcements = useAppStore((s) => s.announcements);
  const policies = useAppStore((s) => s.policies);
  const employees = useAppStore((s) => s.employees);
  const departments = useAppStore((s) => s.departments);
  const locations = useAppStore((s) => s.locations);
  const accounts = useAppStore((s) => s.accounts);
  const session = useAppStore((s) => s.session);
  const publishAnnouncement = useAppStore((s) => s.publishAnnouncement);
  const togglePin = useAppStore((s) => s.toggleAnnouncementPin);
  const markRead = useAppStore((s) => s.markAnnouncementRead);
  const react = useAppStore((s) => s.reactAnnouncement);
  const ackPolicy = useAppStore((s) => s.ackPolicy);
  const publishPolicy = useAppStore((s) => s.publishPolicy);
  const account = accounts.find((a) => a.id === session?.accountId);
  const me = employees.find((e) => e.id === account?.employeeId);
  const role = account?.role || 'employee';
  const canPublish = ['super_admin', 'hr_admin', 'manager'].includes(role);
  const canPublishPolicy = ['super_admin', 'hr_admin'].includes(role);

  const [tab, setTab] = useState(params.get('tab') || 'announcements');
  const [search, setSearch] = useState('');
  const [annOpen, setAnnOpen] = useState(false);
  const [polOpen, setPolOpen] = useState(false);
  const [readAnn, setReadAnn] = useState<Announcement | null>(null);
  const [readPol, setReadPol] = useState<PolicyDoc | null>(null);
  const [polCategory, setPolCategory] = useState('all');
  const [annForm, setAnnForm] = useState({ title: '', body: '', category: 'Company' as Announcement['category'], audienceDept: 'all', audienceLocation: 'all', pinned: false });
  const [polForm, setPolForm] = useState({ title: '', category: 'HR' as PolicyDoc['category'], version: '1.0', effectiveDate: todayISO(), content: '', requiresAck: true });

  useEffect(() => {
    const p = params.get('policy');
    if (p) { const found = useAppStore.getState().policies.find((x) => x.id === p); if (found) { setTab('policies'); setReadPol(found); markReadAnnouncement(found.id); } }
    if (params.get('tab')) setTab(params.get('tab')!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const markReadAnnouncement = (id: string) => { const pol = policies.find((p) => p.id === id); if (pol && me && !pol.ackedBy.includes(me.id)) { /* reading does not acknowledge */ } };
  const changeTab = (t: string) => { setTab(t); setParams(t === 'announcements' ? {} : { tab: t }, { replace: true }); };

  const openAnn = (a: Announcement) => { setReadAnn(a); if (me && !a.readBy.includes(me.id)) markRead(a.id); };
  const openPol = (p: PolicyDoc) => setReadPol(p);
  const pendingAck = policies.filter((p) => p.requiresAck && me && !p.ackedBy.includes(me.id));

  const visibleAnns = announcements.filter((a) => (a.audienceDept === 'all' || !me || a.audienceDept === me.departmentId) && (a.audienceLocation === 'all' || !me || a.audienceLocation === me.locationId))
    .filter((a) => !search.trim() || `${a.title} ${a.body} ${a.category}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt));
  const visiblePols = policies.filter((p) => (polCategory === 'all' || p.category === polCategory) && (!search.trim() || `${p.title} ${p.content} ${p.category}`.toLowerCase().includes(search.trim().toLowerCase())));

  const postAnn = () => {
    if (!annForm.title.trim() || !annForm.body.trim()) { toast('Title and body are required.', 'error'); return; }
    const res = publishAnnouncement(annForm);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) { setAnnOpen(false); setAnnForm({ title: '', body: '', category: 'Company', audienceDept: 'all', audienceLocation: 'all', pinned: false }); }
  };
  const postPol = () => {
    if (!polForm.title.trim() || !polForm.content.trim()) { toast('Title and content are required.', 'error'); return; }
    const res = publishPolicy(polForm);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) { setPolOpen(false); setPolForm({ title: '', category: 'HR', version: '1.0', effectiveDate: todayISO(), content: '', requiresAck: true }); }
  };

  return (
    <div>
      <PageHeader eyebrow="Engagement" title="News & policy library" subtitle="Company announcements targeted by department and location, reactions and read tracking, plus versioned policies with mandatory acknowledgement logs."
        actions={tab === 'announcements' ? (canPublish ? <Button icon={Plus} onClick={() => setAnnOpen(true)}>New announcement</Button> : undefined) : (canPublishPolicy ? <Button icon={Plus} onClick={() => setPolOpen(true)}>Publish policy</Button> : undefined)} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Published announcements" value={announcements.length} icon={Megaphone} hint={`${announcements.filter((a) => a.pinned).length} pinned`} tone="brand" />
        <StatCard label="Unread for me" value={announcements.filter((a) => me && !a.readBy.includes(me.id)).length} icon={Megaphone} hint="Open an announcement to mark it read" tone="warning" />
        <StatCard label="Policies in library" value={policies.length} icon={BookOpen} hint={`${policies.filter((p) => p.requiresAck).length} need acknowledgement`} tone="info" />
        <StatCard label="My pending acknowledgements" value={pendingAck.length} icon={Check} hint={pendingAck.length ? 'Please read and acknowledge' : 'All caught up'} tone={pendingAck.length ? 'danger' : 'success'} />
      </div>

      {pendingAck.length > 0 && (
        <InfoBanner tone="warning" icon={BookOpen} className="mb-5" title={`${pendingAck.length} polic${pendingAck.length === 1 ? 'y needs' : 'ies need'} your acknowledgement`}>
          {pendingAck.slice(0, 3).map((p) => p.title).join(' · ')}. <button className="font-bold underline" onClick={() => changeTab('policies')}>Open policy library</button>
        </InfoBanner>
      )}

      <Tabs className="mb-5" active={tab} onChange={changeTab} tabs={[{ id: 'announcements', label: `Announcements (${announcements.length})` }, { id: 'policies', label: `Policy library (${policies.length})` }]} />

      {tab === 'announcements' && (
        <>
          <div className="mb-4"><SearchInput value={search} onChange={setSearch} placeholder="Search announcements..." className="sm:max-w-sm" /></div>
          {!visibleAnns.length ? <EmptyState icon={Megaphone} title="No announcements for you" description="Announcements targeted to your department and location will appear here." /> : (
            <div className="space-y-4">
              {visibleAnns.map((a) => {
                const author = employees.find((e) => e.id === a.authorId);
                const unread = !!me && !a.readBy.includes(me.id);
                return (
                  <Card key={a.id} className={cn('p-5', unread && 'border-brand-200 ring-2 ring-brand-50')}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <button className="min-w-0 flex-1 text-left" onClick={() => openAnn(a)}>
                        <div className="flex flex-wrap items-center gap-2"><Badge tone={CAT_TONE[a.category] || 'brand'}>{a.category}</Badge>{a.pinned && <Badge tone="warning"><Pin className="h-3 w-3" /> Pinned</Badge>}{unread && <Badge tone="brand">New</Badge>}{a.audienceDept !== 'all' && <Badge tone="neutral">{departments.find((d) => d.id === a.audienceDept)?.name}</Badge>}</div>
                        <h3 className="mt-2 font-display text-base font-bold text-ink-900">{a.title}</h3>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-600">{a.body}</p>
                      </button>
                      {canPublish && (
                        <div className="flex shrink-0 gap-1">
                          <Button size="xs" variant="secondary" icon={Pin} onClick={() => { togglePin(a.id); toast(a.pinned ? 'Announcement unpinned.' : 'Announcement pinned to top.', 'info'); }}>{a.pinned ? 'Unpin' : 'Pin'}</Button>
                        </div>
                      )}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-ink-100 pt-3 text-[11px] text-ink-500">
                      <span className="flex items-center gap-1.5"><Avatar employee={author} size="xs" /> {author ? fullName(author) : 'HR Team'} · {fmtDate(a.publishedAt)}</span>
                      <span>{a.readBy.length} read</span>
                      <div className="ml-auto flex flex-wrap gap-1.5">
                        {REACTIONS.map((emoji) => { const group = a.reactions.find((r) => r.emoji === emoji); const count = group?.userIds.length || 0; const mine = !!me && !!group?.userIds.includes(me.id); return (
                          <button key={emoji} onClick={() => { react(a.id, emoji); }} className={cn('rounded-lg px-2 py-1 text-xs transition', mine ? 'bg-brand-50 ring-1 ring-brand-300' : 'bg-ink-50 hover:bg-ink-100')}>{emoji}{count > 0 && <span className="ml-1 font-bold text-ink-700">{count}</span>}</button>
                        ); })}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === 'policies' && (
        <>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput value={search} onChange={setSearch} placeholder="Search policies by title or content..." className="sm:max-w-sm" />
            <Select value={polCategory} onChange={(e) => setPolCategory(e.target.value)} className="h-10 w-auto min-w-[150px] py-0 text-xs"><option value="all">All categories</option>{POLICY_CATS.map((c) => <option key={c}>{c}</option>)}</Select>
          </div>
          {!visiblePols.length ? <EmptyState icon={BookOpen} title="No policies found" description="Try another search or category." /> : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visiblePols.map((p) => { const acked = !!me && p.ackedBy.includes(me.id); const pct = employees.length ? Math.round((p.ackedBy.length / employees.length) * 100) : 0; return (
                <Card key={p.id} className="flex flex-col p-5">
                  <div className="flex items-start justify-between gap-2"><Badge tone="neutral">{p.category}</Badge><span className="text-[11px] font-semibold text-ink-400">v{p.version}</span></div>
                  <h3 className="mt-2 font-display text-base font-bold text-ink-900">{p.title}</h3>
                  <p className="mt-1 line-clamp-3 flex-1 text-xs leading-relaxed text-ink-600">{p.content}</p>
                  <p className="mt-3 text-[11px] text-ink-400">Effective {fmtDate(p.effectiveDate)} · updated {fmtDate(p.updatedAt)}</p>
                  {p.requiresAck && (
                    <div className="mt-3">
                      <div className="mb-1 flex justify-between text-[10px] font-semibold text-ink-500"><span>Acknowledgements</span><span>{p.ackedBy.length}/{employees.length} · {pct}%</span></div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
                    </div>
                  )}
                  <div className="mt-4 flex gap-2">
                    <Button size="sm" variant="secondary" className="flex-1" icon={BookOpen} onClick={() => openPol(p)}>Read policy</Button>
                    {p.requiresAck && !acked && me && <Button size="sm" icon={Check} onClick={() => { const r = ackPolicy(p.id); toast(r.message, r.ok ? 'success' : 'error'); }}>Acknowledge</Button>}
                    {p.requiresAck && acked && <Badge tone="success"><Check className="h-3 w-3" /> Acknowledged</Badge>}
                  </div>
                </Card>
              ); })}
            </div>
          )}
        </>
      )}

      <Modal open={!!readAnn} onClose={() => setReadAnn(null)} title={readAnn?.title || ''} description={readAnn ? `${readAnn.category} · ${fmtDate(readAnn.publishedAt)} · ${readAnn.readBy.length} people have read this` : ''} size="lg" footer={<Button onClick={() => setReadAnn(null)}>Close</Button>}>
        {readAnn && (
          <div>
            <div className="mb-4 flex flex-wrap gap-2">{REACTIONS.map((emoji) => { const count = readAnn.reactions.find((r) => r.emoji === emoji)?.userIds.length || 0; return <Button key={emoji} size="xs" variant="secondary" onClick={() => react(readAnn.id, emoji)}>{emoji} {count || ''}</Button>; })}</div>
            <div className="whitespace-pre-line text-sm leading-relaxed text-ink-700">{readAnn.body}</div>
          </div>
        )}
      </Modal>

      <Modal open={!!readPol} onClose={() => setReadPol(null)} title={readPol?.title || ''} description={readPol ? `${readPol.category} · Version ${readPol.version} · Effective ${fmtDate(readPol.effectiveDate)}` : ''} size="lg"
        footer={<>{readPol && readPol.requiresAck && me && !readPol.ackedBy.includes(me.id) && <Button icon={Check} onClick={() => { const r = ackPolicy(readPol.id); toast(r.message, r.ok ? 'success' : 'error'); if (r.ok) setReadPol({ ...readPol, ackedBy: [...readPol.ackedBy, me.id] }); }}>I have read and acknowledge</Button>}<Button variant="secondary" onClick={() => setReadPol(null)}>Close</Button></>}>
        {readPol && (
          <div>
            <div className="whitespace-pre-line rounded-xl bg-ink-50/70 p-4 text-sm leading-relaxed text-ink-700">{readPol.content}</div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-500">
              <span>Acknowledgement log: {readPol.ackedBy.length} of {employees.length} employees · {readPol.fileName}</span>
              {readPol.requiresAck && me && readPol.ackedBy.includes(me.id) && <Badge tone="success"><Check className="h-3 w-3" /> You acknowledged this policy</Badge>}
            </div>
            {canPublishPolicy && readPol.requiresAck && (
              <details className="mt-4 rounded-xl border border-ink-200 p-3 text-xs"><summary className="cursor-pointer font-semibold text-ink-700">Who has acknowledged?</summary><div className="mt-2 flex flex-wrap gap-1.5">{readPol.ackedBy.map((id) => { const e = employees.find((x) => x.id === id); return <span key={id} className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">{e ? fullName(e) : id}</span>; })}</div></details>
            )}
          </div>
        )}
      </Modal>

      <Modal open={annOpen} onClose={() => setAnnOpen(false)} title="New announcement" description="Target by department and location. Employees receive an in-app notification; unread posts are highlighted until opened." size="lg" footer={<><Button variant="secondary" onClick={() => setAnnOpen(false)}>Cancel</Button><Button icon={Megaphone} onClick={postAnn}>Publish announcement</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" required className="sm:col-span-2"><Input value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} placeholder="e.g. Annual offsite — save the date!" /></Field>
          <Field label="Category"><Select value={annForm.category} onChange={(e) => setAnnForm({ ...annForm, category: e.target.value as Announcement['category'] })}>{['Company', 'HR', 'Event', 'Celebration', 'Alert'].map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Audience department"><Select value={annForm.audienceDept} onChange={(e) => setAnnForm({ ...annForm, audienceDept: e.target.value })}><option value="all">All departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
          <Field label="Audience location"><Select value={annForm.audienceLocation} onChange={(e) => setAnnForm({ ...annForm, audienceLocation: e.target.value })}><option value="all">All locations</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>
          <div className="flex items-end"><Toggle checked={annForm.pinned} onChange={(v) => setAnnForm({ ...annForm, pinned: v })} label="Pin to top" description="Pinned posts stay above newer ones." /></div>
          <Field label="Message" required className="sm:col-span-2"><Textarea className="min-h-[130px]" value={annForm.body} onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })} placeholder="Write the announcement..." /></Field>
        </div>
      </Modal>

      <Modal open={polOpen} onClose={() => setPolOpen(false)} title="Publish policy" description="Publishing a policy with mandatory acknowledgement notifies all employees and tracks who has read and accepted it." size="lg" footer={<><Button variant="secondary" onClick={() => setPolOpen(false)}>Cancel</Button><Button icon={Plus} onClick={postPol}>Publish policy</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Policy title" required className="sm:col-span-2"><Input value={polForm.title} onChange={(e) => setPolForm({ ...polForm, title: e.target.value })} placeholder="e.g. Remote Work Policy" /></Field>
          <Field label="Category"><Select value={polForm.category} onChange={(e) => setPolForm({ ...polForm, category: e.target.value as PolicyDoc['category'] })}>{POLICY_CATS.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Version"><Input value={polForm.version} onChange={(e) => setPolForm({ ...polForm, version: e.target.value })} /></Field>
          <Field label="Effective date"><Input type="date" value={polForm.effectiveDate} onChange={(e) => setPolForm({ ...polForm, effectiveDate: e.target.value })} /></Field>
          <div className="flex items-end"><Toggle checked={polForm.requiresAck} onChange={(v) => setPolForm({ ...polForm, requiresAck: v })} label="Mandatory acknowledgement" description="Employees must confirm they have read it." /></div>
          <Field label="Policy content" required className="sm:col-span-2"><Textarea className="min-h-[170px]" value={polForm.content} onChange={(e) => setPolForm({ ...polForm, content: e.target.value })} placeholder="Full policy text..." /></Field>
        </div>
      </Modal>
    </div>
  );
}
