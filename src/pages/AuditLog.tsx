import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, FileSpreadsheet, ScrollText, ShieldCheck } from 'lucide-react';
import { useAppStore } from '../store';
import type { AuditEntry } from '../types';
import { Badge, Button, Card, EmptyState, PageHeader, SearchInput, Select, StatCard, toast } from '../components/ui';
import { exportCSV, exportXLSX } from '../lib/exports';
import { cn, fmtDate } from '../lib/utils';

const ACTIONS: AuditEntry['action'][] = ['login', 'login_failed', 'logout', 'create', 'update', 'delete', 'approve', 'reject', 'export', 'security', 'workflow', 'payroll'];
const ACTION_TONE: Record<string, 'success' | 'danger' | 'info' | 'warning' | 'neutral' | 'brand'> = { login: 'success', login_failed: 'danger', logout: 'neutral', create: 'brand', update: 'info', delete: 'danger', approve: 'success', reject: 'warning', export: 'info', security: 'danger', workflow: 'purple' as never, payroll: 'success' };

export default function AuditLog() {
  const auditLog = useAppStore((s) => s.auditLog);
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('all');
  const [entity, setEntity] = useState('all');
  const [actor, setActor] = useState('all');
  const [expanded, setExpanded] = useState<string | null>(null);

  const entities = useMemo(() => Array.from(new Set(auditLog.map((a) => a.entity))).sort(), [auditLog]);
  const actors = useMemo(() => Array.from(new Set(auditLog.map((a) => a.actorName))).sort(), [auditLog]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLog.filter((a) => (action === 'all' || a.action === action) && (entity === 'all' || a.entity === entity) && (actor === 'all' || a.actorName === actor))
      .filter((a) => !q || `${a.description} ${a.entity} ${a.actorName} ${a.entityId || ''} ${a.ip}`.toLowerCase().includes(q))
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [auditLog, search, action, entity, actor]);

  const headers = ['Timestamp', 'Actor', 'Role', 'Action', 'Entity', 'Entity ID', 'Description', 'IP', 'Before', 'After'];
  const rows = filtered.map((a) => [a.timestamp, a.actorName, a.actorRole, a.action, a.entity, a.entityId || '', a.description, a.ip, a.before || '', a.after || '']);
  const exportLog = (fmt: 'csv' | 'xlsx') => {
    if (fmt === 'csv') exportCSV('audit_log', headers, rows); else exportXLSX('audit_log', [{ name: 'Audit Log', headers, rows }]);
    toast(`Audit log exported as ${fmt.toUpperCase()} (${rows.length} entries).`, 'success');
  };

  const securityEvents = auditLog.filter((a) => ['login_failed', 'security'].includes(a.action)).length;
  const failedToday = auditLog.filter((a) => a.action === 'login_failed' && a.timestamp.slice(0, 10) === new Date().toISOString().slice(0, 10)).length;

  return (
    <div>
      <PageHeader eyebrow="Administration" title="Audit log" subtitle="Immutable trail of security and data events: logins, failures, approvals, payroll actions, exports and configuration changes. Click a row to see before/after values."
        actions={<><Button variant="secondary" icon={Download} onClick={() => exportLog('csv')}>CSV</Button><Button variant="secondary" icon={FileSpreadsheet} onClick={() => exportLog('xlsx')}>XLSX</Button></>} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total audit entries" value={auditLog.length} icon={ScrollText} hint="Oldest to newest retained" tone="brand" />
        <StatCard label="Entries shown" value={filtered.length} icon={ScrollText} hint="Matching current filters" tone="info" />
        <StatCard label="Failed logins today" value={failedToday} icon={ShieldCheck} hint="Wrong PIN, unknown ID or locked account" tone={failedToday ? 'warning' : 'success'} />
        <StatCard label="Security events" value={securityEvents} icon={ShieldCheck} hint="Lockouts, PIN resets, MFA, recovery" tone="purple" />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-ink-100 p-4 xl:flex-row xl:items-center">
          <SearchInput value={search} onChange={setSearch} placeholder="Search description, actor, entity, IP..." className="flex-1 xl:max-w-sm" />
          <div className="flex flex-wrap gap-2">
            <Select value={action} onChange={(e) => setAction(e.target.value)} className="h-10 w-auto min-w-[135px] py-0 text-xs"><option value="all">All actions</option>{ACTIONS.map((a) => <option key={a} value={a}>{a.replace('_', ' ')}</option>)}</Select>
            <Select value={entity} onChange={(e) => setEntity(e.target.value)} className="h-10 w-auto min-w-[150px] py-0 text-xs"><option value="all">All entities</option>{entities.map((e) => <option key={e} value={e}>{e}</option>)}</Select>
            <Select value={actor} onChange={(e) => setActor(e.target.value)} className="h-10 w-auto min-w-[150px] py-0 text-xs"><option value="all">All actors</option>{actors.map((a) => <option key={a} value={a}>{a}</option>)}</Select>
          </div>
        </div>

        {!filtered.length ? <EmptyState icon={ScrollText} title="No audit entries match" description="Try clearing the search or selecting a different action, entity or actor." action={<Button size="sm" variant="secondary" onClick={() => { setSearch(''); setAction('all'); setEntity('all'); setActor('all'); }}>Reset filters</Button>} /> : (
          <div className="overflow-x-auto">
            <table className="table-base min-w-[980px]">
              <thead><tr><th className="w-8"></th><th>Timestamp</th><th>Actor</th><th>Action</th><th>Entity</th><th>Description</th><th>IP</th></tr></thead>
              <tbody>
                {filtered.slice(0, 300).map((a) => {
                  const open = expanded === a.id;
                  return (
                    <Fragment key={a.id}>
                      <tr className="cursor-pointer" onClick={() => setExpanded(open ? null : a.id)}>
                        <td>{open ? <ChevronDown className="h-4 w-4 text-ink-400" /> : <ChevronRight className="h-4 w-4 text-ink-300" />}</td>
                        <td className="whitespace-nowrap text-xs text-ink-600">{fmtDate(a.timestamp)} <span className="text-ink-400">{a.timestamp.slice(11, 16)}</span></td>
                        <td><p className="text-xs font-semibold text-ink-800">{a.actorName}</p><p className="text-[10px] text-ink-500">{a.actorRole}</p></td>
                        <td><Badge tone={ACTION_TONE[a.action] || 'neutral'}>{a.action.replace('_', ' ')}</Badge></td>
                        <td><p className="text-xs text-ink-700">{a.entity}</p>{a.entityId && <p className="text-[10px] text-ink-400">{a.entityId}</p>}</td>
                        <td className="max-w-[380px]"><p className="line-clamp-2 text-xs text-ink-700">{a.description}</p></td>
                        <td className="whitespace-nowrap font-mono text-[11px] text-ink-500">{a.ip}</td>
                      </tr>
                      {open && (
                        <tr className="bg-ink-50/60">
                          <td></td>
                          <td colSpan={6} className="py-3">
                            <div className="grid gap-3 md:grid-cols-2">
                              <div className="rounded-xl border border-ink-200 bg-white p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Description</p><p className="mt-1 text-xs leading-relaxed text-ink-700">{a.description}</p><p className="mt-2 font-mono text-[10px] text-ink-400">Entry ID: {a.id} · {a.timestamp}</p></div>
                              <div className="rounded-xl border border-ink-200 bg-white p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Before → After</p>
                                {a.before || a.after ? (
                                  <div className="mt-1.5 grid gap-2"><div className="rounded-lg bg-rose-50 p-2 font-mono text-[10px] leading-relaxed text-rose-800 break-words"><b>Before:</b> {a.before || '—'}</div><div className="rounded-lg bg-emerald-50 p-2 font-mono text-[10px] leading-relaxed text-emerald-800 break-words"><b>After:</b> {a.after || '—'}</div></div>
                                ) : <p className="mt-1 text-xs text-ink-500">No field-level diff recorded for this event.</p>}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 bg-ink-50/40 px-4 py-2.5 text-[11px] text-ink-500">
          <span>Showing {Math.min(300, filtered.length)} of {filtered.length} matching entries ({auditLog.length} total)</span>
          <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" /> Audit entries are append-only. In production they are written to immutable, access-controlled storage.</span>
        </div>
      </Card>
    </div>
  );
}
