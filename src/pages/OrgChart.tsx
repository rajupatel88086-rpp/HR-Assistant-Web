import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toPng } from 'html-to-image';
import { ChevronDown, ChevronRight, Download, FileImage, Minus, Network, Plus, Search, Users } from 'lucide-react';
import { useAppStore } from '../store';
import type { Employee } from '../types';
import { Avatar, Badge, Button, Card, InfoBanner, PageHeader, SearchInput, Select, StatCard, toast } from '../components/ui';
import { imagePDF } from '../lib/exports';
import { cn, fullName, todayISO } from '../lib/utils';

export default function OrgChart() {
  const navigate = useNavigate();
  const employees = useAppStore((s) => s.employees);
  const departments = useAppStore((s) => s.departments);
  const [dept, setDept] = useState('all');
  const [search, setSearch] = useState('');
  const [zoom, setZoom] = useState(0.85);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const chartRef = useRef<HTMLDivElement>(null);

  const active = employees.filter((e) => e.status !== 'Terminated');
  const roots = active.filter((e) => !e.managerId || !active.some((m) => m.id === e.managerId));
  const root = roots.find((e) => e.departmentId === 'DEPT-EXEC') || roots[0];

  const visibleIds = useMemo(() => {
    if (dept === 'all') return null;
    const set = new Set<string>();
    const byManager = new Map<string, Employee[]>();
    active.forEach((e) => {
      if (!e.managerId) return;
      if (!byManager.has(e.managerId)) byManager.set(e.managerId, []);
      byManager.get(e.managerId)!.push(e);
    });
    const includeAncestors = (id: string | null) => {
      let cur = active.find((e) => e.id === id);
      while (cur) {
        set.add(cur.id);
        cur = cur.managerId ? active.find((e) => e.id === cur!.managerId) : undefined;
      }
    };
    const includeDescendants = (id: string) => {
      set.add(id);
      (byManager.get(id) || []).forEach((c) => includeDescendants(c.id));
    };
    active.filter((e) => e.departmentId === dept).forEach((e) => {
      includeAncestors(e.id);
      includeDescendants(e.id);
    });
    return set;
  }, [dept, active]);

  const q = search.trim().toLowerCase();
  const matches = (e: Employee) => !!q && `${e.firstName} ${e.lastName} ${e.designation} ${e.id}`.toLowerCase().includes(q);
  const visibleChildren = (id: string) =>
    active.filter((e) => e.managerId === id && (!visibleIds || visibleIds.has(e.id))).sort((a, b) => (Number(b.isManager) - Number(a.isManager)) || fullName(a).localeCompare(fullName(b)));

  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exportImage = async () => {
    if (!chartRef.current) return null;
    setBusy(true);
    try {
      const node = chartRef.current;
      const dataUrl = await toPng(node, { backgroundColor: '#ffffff', pixelRatio: 2, cacheBust: true, width: node.scrollWidth, height: node.scrollHeight });
      return dataUrl;
    } catch {
      toast('Could not render the org chart image. Please try again.', 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const downloadPNG = async () => {
    const dataUrl = await exportImage();
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `org_chart_${todayISO()}.png`;
    a.click();
    toast('Org chart exported as PNG.', 'success');
  };

  const downloadPDF = async () => {
    const dataUrl = await exportImage();
    if (!dataUrl || !chartRef.current) return;
    imagePDF(dataUrl, `org_chart_${todayISO()}.pdf`, 'Organisation Chart', chartRef.current.scrollWidth, chartRef.current.scrollHeight);
    toast('Org chart exported as PDF.', 'success');
  };

  const managers = active.filter((e) => active.some((c) => c.managerId === e.id)).length;
  const layers = (() => {
    let depth = 0;
    let cur = [root].filter(Boolean) as Employee[];
    const seen = new Set<string>();
    while (cur.length && depth < 20) {
      depth++;
      cur.forEach((e) => seen.add(e.id));
      cur = active.filter((e) => e.managerId && cur.some((p) => p.id === e.managerId) && !seen.has(e.id));
    }
    return depth;
  })();

  const renderNode = (emp: Employee, depth = 0) => {
    const kids = visibleChildren(emp.id);
    const isCollapsed = collapsed.has(emp.id);
    const deptObj = departments.find((d) => d.id === emp.departmentId);
    const isMatch = matches(emp);
    const ancestorHasMatch = q && kids.some((k) => `${k.firstName} ${k.lastName} ${k.designation} ${k.id}`.toLowerCase().includes(q));
    const open = !isCollapsed;
    return (
      <div key={emp.id} className={cn('relative', depth > 0 && 'ml-5 border-l border-slate-200 pl-5 sm:ml-8 sm:pl-7')}>
        {depth > 0 && <span className="absolute -left-px top-[26px] h-px w-5 bg-slate-200 sm:w-7" />}
        <div className="relative py-1.5">
          <div className={cn('inline-flex max-w-full items-center gap-2.5 rounded-2xl border bg-white p-2.5 pr-3 shadow-sm transition-all sm:gap-3 sm:p-3 sm:pr-4', isMatch ? 'border-brand-400 ring-4 ring-brand-100' : 'border-ink-200 hover:border-brand-200 hover:shadow-md')}>
            {kids.length > 0 ? (
              <button onClick={() => toggle(emp.id)} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-500 transition hover:bg-ink-100 hover:text-ink-900" aria-label={open ? 'Collapse reports' : 'Expand reports'}>
                {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
            ) : <span className="w-1 sm:w-2" />}
            <button onClick={() => navigate(`/employees?focus=${emp.id}`)} className="flex min-w-0 items-center gap-2.5 text-left sm:gap-3">
              <Avatar employee={emp} size={depth === 0 ? 'lg' : 'md'} />
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-[13px] font-bold text-ink-900 sm:text-sm">{fullName(emp)}</span>
                  {emp.id === 'EMP-0001' && <Badge tone="dark">CEO</Badge>}
                  {emp.status !== 'Active' && <Badge tone={emp.status === 'On Leave' ? 'warning' : 'info'}>{emp.status}</Badge>}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-ink-500 sm:text-xs">{emp.designation}</span>
                <span className="mt-1 flex items-center gap-1.5 text-[10px] text-ink-400">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: deptObj?.color || '#6366f1' }} /> {deptObj?.name}
                  {kids.length > 0 && <span>· {kids.length} report{kids.length === 1 ? '' : 's'}</span>}
                </span>
              </span>
            </button>
          </div>
        </div>
        {open && kids.length > 0 && <div>{kids.map((c) => renderNode(c, depth + 1))}</div>}
        {!open && kids.length > 0 && (
          <button onClick={() => toggle(emp.id)} className="relative ml-2 mt-1 inline-flex items-center gap-1 rounded-lg bg-ink-100 px-2 py-1 text-[10px] font-semibold text-ink-600 hover:bg-ink-200">
            +{kids.length} hidden · show
          </button>
        )}
      </div>
    );
  };

  return (
    <div>
      <PageHeader
        eyebrow="Core HR"
        title="Organisation chart"
        subtitle="See how NovaOrbit is structured, who reports to whom, and where every team sits. Search, filter by department, collapse branches and export the chart."
        actions={<><Button variant="secondary" icon={FileImage} loading={busy} onClick={() => void downloadPNG()}>PNG</Button><Button variant="secondary" icon={Download} loading={busy} onClick={() => void downloadPDF()}>PDF</Button></>}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="People in chart" value={active.length} icon={Users} hint="All active employees" tone="brand" />
        <StatCard label="People managers" value={managers} icon={Network} hint="Have at least one direct report" tone="purple" />
        <StatCard label="Departments" value={new Set(active.map((e) => e.departmentId)).size} icon={Network} hint="Across 5 locations" tone="info" />
        <StatCard label="Reporting layers" value={layers} icon={Network} hint="From CEO to most junior role" tone="success" />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-ink-100 p-4 lg:flex-row lg:items-center">
          <SearchInput value={search} onChange={setSearch} placeholder="Highlight a person by name, role or ID..." className="flex-1 lg:max-w-xs" />
          <Select value={dept} onChange={(e) => setDept(e.target.value)} className="h-10 w-auto min-w-[170px] py-0 text-xs">
            <option value="all">All departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
          <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
            <Button variant="secondary" size="sm" onClick={() => setCollapsed(new Set())}>Expand all</Button>
            <Button variant="secondary" size="sm" onClick={() => setCollapsed(new Set(active.filter((e) => active.some((c) => c.managerId === e.id)).map((e) => e.id)))}>Collapse all</Button>
            <div className="flex items-center gap-1 rounded-xl border border-ink-200 p-0.5">
              <button onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.1) * 10) / 10))} className="rounded-lg p-1.5 text-ink-500 hover:bg-ink-100" aria-label="Zoom out"><Minus className="h-3.5 w-3.5" /></button>
              <span className="w-11 text-center text-[11px] font-bold text-ink-600">{Math.round(zoom * 100)}%</span>
              <button onClick={() => setZoom((z) => Math.min(1.3, Math.round((z + 0.1) * 10) / 10))} className="rounded-lg p-1.5 text-ink-500 hover:bg-ink-100" aria-label="Zoom in"><Plus className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        </div>

        {q && !active.some(matches) && (
          <div className="px-4 pt-4"><InfoBanner tone="warning">No one matches “{search}”. Try a different name, designation or employee ID.</InfoBanner></div>
        )}
        {dept !== 'all' && (
          <div className="px-4 pt-4"><InfoBanner tone="brand">Showing the {departments.find((d) => d.id === dept)?.name} branch with its reporting line to the CEO. Collapsed and unrelated branches are hidden.</InfoBanner></div>
        )}

        <div className="org-lines max-h-[70vh] overflow-auto bg-[#fbfcfe] p-5 sm:p-8">
          <div ref={chartRef} className="inline-block min-w-max rounded-2xl bg-[#fbfcfe] p-4" style={{ zoom }}>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-ink-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-ink-600 shadow-sm">
              <Network className="h-3.5 w-3.5 text-brand-600" /> {useAppStore.getState().settings.companyName} · {dept === 'all' ? 'Company-wide' : departments.find((d) => d.id === dept)?.name} · {todayISO()}
            </div>
            <div>{root ? renderNode(root) : <p className="text-sm text-ink-500">No organisation data yet.</p>}</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 px-4 py-2.5 text-[11px] text-ink-500">
          <span>Tip: click a card to open the employee profile. Use the chevron to collapse or expand a branch.</span>
          <span>Managers are shown before individual contributors at each level.</span>
        </div>
      </Card>
    </div>
  );
}
