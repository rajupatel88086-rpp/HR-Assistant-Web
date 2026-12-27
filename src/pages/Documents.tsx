import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Download, FileCheck2, FileText, History, PenLine, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useAppStore } from '../store';
import type { DocumentFile, Employee } from '../types';
import { Avatar, Badge, Button, Card, EmptyState, Field, InfoBanner, Input, Modal, PageHeader, SearchInput, Select, StatCard, TableEmpty, Toggle, toast } from '../components/ui';
import { exportTablePDF } from '../lib/exports';
import { cn, diffDays, fmtDate, fullName, todayISO } from '../lib/utils';

const CATEGORIES: DocumentFile['category'][] = ['Identity', 'Employment', 'Education', 'Payroll', 'Medical', 'Policy', 'Other'];

export default function Documents() {
  const [params, setParams] = useSearchParams();
  const documents = useAppStore((s) => s.documents);
  const employees = useAppStore((s) => s.employees);
  const accounts = useAppStore((s) => s.accounts);
  const session = useAppStore((s) => s.session);
  const uploadDocument = useAppStore((s) => s.uploadDocument);
  const signDocument = useAppStore((s) => s.signDocument);
  const deleteDocument = useAppStore((s) => s.deleteDocument);
  const account = accounts.find((a) => a.id === session?.accountId);
  const me = employees.find((e) => e.id === account?.employeeId);
  const role = account?.role || 'employee';
  const isHr = ['super_admin', 'hr_admin'].includes(role);
  const isPayroll = role === 'payroll_officer';
  const isAuditor = role === 'auditor';
  const readOnly = isAuditor;
  const canSeeAll = isHr || isPayroll || isAuditor;

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [employeeFilter, setEmployeeFilter] = useState(params.get('employee') || 'all');
  const [expiryFilter, setExpiryFilter] = useState('all');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [signDoc, setSignDoc] = useState<DocumentFile | null>(null);
  const [signature, setSignature] = useState('');
  const [historyDoc, setHistoryDoc] = useState<DocumentFile | null>(null);
  const [deleteDoc, setDeleteDoc] = useState<DocumentFile | null>(null);
  const versionInputRef = useRef<HTMLInputElement>(null);
  const pendingVersionId = useRef<string | null>(null);

  const [form, setForm] = useState({ employeeId: me?.id || '', name: '', category: 'Identity' as DocumentFile['category'], expiryDate: '', confidential: false, fileName: '', sizeKb: 0 });

  useEffect(() => {
    if (params.get('employee')) {
      setEmployeeFilter(params.get('employee')!);
      const p = new URLSearchParams(params);
      p.delete('employee');
      setParams(p, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scopeEmployees = useMemo(() => {
    if (!me) return [];
    if (canSeeAll) return employees.filter((e) => e.status !== 'Terminated' || documents.some((d) => d.employeeId === e.id));
    if (role === 'manager') {
      return employees.filter((e) => (e.managerId === me.id || e.id === me.id) && e.status !== 'Terminated');
    }
    return employees.filter((e) => e.id === me.id);
  }, [employees, me, role, canSeeAll, documents]);

  const visibleDocs = useMemo(() => {
    if (!me) return [];
    return documents
      .filter((d) => {
        if (canSeeAll) return true;
        if (role === 'manager') return scopeEmployees.some((e) => e.id === d.employeeId) && !d.confidential;
        return d.employeeId === me.id;
      })
      .filter((d) => category === 'all' || d.category === category)
      .filter((d) => employeeFilter === 'all' || d.employeeId === employeeFilter)
      .filter((d) => {
        if (expiryFilter === 'expiring') return !!d.expiryDate && d.expiryDate >= todayISO() && diffDays(todayISO(), d.expiryDate || todayISO()) <= 45;
        if (expiryFilter === 'expired') return !!d.expiryDate && d.expiryDate < todayISO();
        if (expiryFilter === 'unsigned') return !d.signed;
        return true;
      })
      .filter((d) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        const emp = employees.find((e) => e.id === d.employeeId);
        return `${d.name} ${d.category} ${d.fileName} ${d.employeeId} ${emp ? fullName(emp) : ''}`.toLowerCase().includes(q);
      })
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }, [documents, employees, me, role, canSeeAll, scopeEmployees, category, employeeFilter, expiryFilter, search]);

  const scopedDocs = documents.filter((d) => (canSeeAll ? true : role === 'manager' ? scopeEmployees.some((e) => e.id === d.employeeId) && !d.confidential : d.employeeId === me?.id));
  const expiring = scopedDocs.filter((d) => d.expiryDate && d.expiryDate >= todayISO() && diffDays(todayISO(), d.expiryDate || todayISO()) <= 45);
  const expired = scopedDocs.filter((d) => d.expiryDate && d.expiryDate < todayISO());
  const unsigned = scopedDocs.filter((d) => !d.signed);

  const canUploadFor = (empId: string) => isHr || isPayroll || (empId === me?.id && !readOnly);
  const canSignDoc = (d: DocumentFile) => !readOnly && (isHr || d.employeeId === me?.id);
  const openUpload = () => {
    setForm({ employeeId: employeeFilter !== 'all' ? employeeFilter : me?.id || '', name: '', category: 'Identity', expiryDate: '', confidential: false, fileName: '', sizeKb: 0 });
    setUploadOpen(true);
  };

  const submitUpload = () => {
    if (!form.employeeId || !form.name.trim() || !form.fileName) {
      toast('Select an employee, enter a document name and choose a file.', 'error');
      return;
    }
    uploadDocument({ employeeId: form.employeeId, name: form.name.trim(), category: form.category, fileName: form.fileName, sizeKb: form.sizeKb || 220, expiryDate: form.expiryDate || undefined, confidential: form.confidential || form.category === 'Medical' });
    const existing = documents.find((d) => d.employeeId === form.employeeId && d.name.toLowerCase() === form.name.trim().toLowerCase());
    toast(existing ? `New version (v${existing.version + 1}) uploaded for ${form.name}.` : `${form.name} uploaded.`, 'success');
    setUploadOpen(false);
  };

  const confirmSign = () => {
    if (!signDoc) return;
    if (!signature.trim()) { toast('Type your full name as an electronic signature.', 'error'); return; }
    signDocument(signDoc.id, signature.trim());
    toast(`E-signature applied to ${signDoc.name}.`, 'success');
    setSignDoc(null);
    setSignature('');
  };

  const downloadDoc = (d: DocumentFile) => {
    const emp = employees.find((e) => e.id === d.employeeId);
    exportTablePDF({
      filename: `${d.name.replace(/\s+/g, '_')}_${d.employeeId}_v${d.version}.pdf`, title: d.name, subtitle: `${d.category} · Version ${d.version}`, orientation: 'portrait',
      headers: ['Field', 'Detail'],
      rows: [
        ['Employee', emp ? `${fullName(emp)} (${emp.id})` : d.employeeId], ['Category', d.category], ['File name', d.fileName], ['Version', `v${d.version}`],
        ['Uploaded on', fmtDate(d.uploadedAt)], ['Uploaded by', d.uploadedBy], ['Expiry date', d.expiryDate ? fmtDate(d.expiryDate) : 'No expiry'],
        ['E-signature', d.signed ? `Signed by ${d.signatureName || '—'} on ${fmtDate(d.signedAt)}` : 'Not signed'], ['Confidentiality', d.confidential ? 'Confidential — restricted access' : 'Standard'],
        ['Note', 'This PDF is a system-generated summary of the document stored in NovaHR. In production the original file is streamed from encrypted object storage.'],
      ],
    });
    toast('Demo PDF summary downloaded.', 'success');
  };

  const triggerNewVersion = (d: DocumentFile) => {
    pendingVersionId.current = d.id;
    versionInputRef.current?.click();
  };

  const onVersionFile = (file: File) => {
    const doc = documents.find((d) => d.id === pendingVersionId.current);
    if (!doc) return;
    uploadDocument({ employeeId: doc.employeeId, name: doc.name, category: doc.category, fileName: file.name, sizeKb: Math.max(1, Math.round(file.size / 1024)), expiryDate: doc.expiryDate, confidential: doc.confidential });
    toast(`New version v${doc.version + 1} uploaded for ${doc.name}. It now needs a fresh e-signature.`, 'success');
    pendingVersionId.current = null;
  };

  return (
    <div>
      <input ref={versionInputRef} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onVersionFile(f); e.target.value = ''; }} />
      <PageHeader
        eyebrow="Core HR"
        title="Document management"
        subtitle="Upload, version and e-sign employee documents. Expiry alerts keep visas, passports, certifications and contracts compliant."
        actions={!readOnly ? <Button icon={Upload} onClick={openUpload}>Upload document</Button> : <Badge tone="info">Read-only access</Badge>}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Documents in scope" value={scopedDocs.length} icon={FileText} hint={`${new Set(scopedDocs.map((d) => d.employeeId)).size} employees`} tone="brand" />
        <StatCard label="Expiring in 45 days" value={expiring.length} icon={AlertTriangle} hint="Renew before expiry" tone="warning" />
        <StatCard label="Expired" value={expired.length} icon={AlertTriangle} hint="Action required" tone={expired.length ? 'danger' : 'success'} />
        <StatCard label="Awaiting e-signature" value={unsigned.length} icon={PenLine} hint="Signed digitally in-app" tone="purple" />
      </div>

      {!readOnly && (expiring.length > 0 || expired.length > 0) && (
        <div className="mb-5 space-y-2">
          {expired.map((d) => {
            const emp = employees.find((e) => e.id === d.employeeId);
            return <InfoBanner key={d.id} tone="danger" icon={AlertTriangle} title={`Expired: ${d.name} — ${emp ? fullName(emp) : d.employeeId}`}>Expired on {fmtDate(d.expiryDate)}. Upload a renewed document to stay compliant. <button className="font-bold underline" onClick={() => setExpiryFilter('expired')}>Show expired</button></InfoBanner>;
          })}
          {expiring.slice(0, 2).map((d) => {
            const emp = employees.find((e) => e.id === d.employeeId);
            return <InfoBanner key={d.id} tone="warning" icon={AlertTriangle} title={`Expiring soon: ${d.name} — ${emp ? fullName(emp) : d.employeeId}`}>Expires on {fmtDate(d.expiryDate)} ({diffDays(todayISO(), d.expiryDate || todayISO())} days). <button className="font-bold underline" onClick={() => setExpiryFilter('expiring')}>Show expiring</button></InfoBanner>;
          })}
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-ink-100 p-4 xl:flex-row xl:items-center">
          <SearchInput value={search} onChange={setSearch} placeholder="Search documents, file names, employees..." className="flex-1 xl:max-w-sm" />
          <div className="flex flex-wrap items-center gap-2">
            {canSeeAll && (
              <Select value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)} className="h-10 w-auto min-w-[160px] py-0 text-xs">
                <option value="all">All employees</option>
                {scopeEmployees.map((e) => <option key={e.id} value={e.id}>{fullName(e)}</option>)}
              </Select>
            )}
            <Select value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 w-auto min-w-[130px] py-0 text-xs">
              <option value="all">All categories</option>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </Select>
            <Select value={expiryFilter} onChange={(e) => setExpiryFilter(e.target.value)} className="h-10 w-auto min-w-[130px] py-0 text-xs">
              <option value="all">Any status</option>
              <option value="expiring">Expiring soon</option>
              <option value="expired">Expired</option>
              <option value="unsigned">Unsigned</option>
            </Select>
          </div>
        </div>

        {!visibleDocs.length ? (
          <EmptyState icon={FileText} title="No documents found" description={readOnly ? 'No documents match these filters.' : 'Upload an identity document, contract or certificate to get started.'} action={!readOnly ? <Button size="sm" icon={Upload} onClick={openUpload}>Upload document</Button> : undefined} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base min-w-[1000px]">
              <thead><tr><th>Document</th>{canSeeAll && <th>Employee</th>}<th>Version</th><th>Uploaded</th><th>Expiry</th><th>E-signature</th><th className="text-right">Actions</th></tr></thead>
              <tbody>
                {visibleDocs.map((d) => {
                  const emp = employees.find((e) => e.id === d.employeeId);
                  const expiringSoon = d.expiryDate && d.expiryDate >= todayISO() && diffDays(todayISO(), d.expiryDate || todayISO()) <= 45;
                  const isExpired = d.expiryDate && d.expiryDate < todayISO();
                  return (
                    <tr key={d.id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><FileText className="h-4 w-4" /></span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink-900">{d.name} {d.confidential && <Badge tone="pink" className="ml-1">Confidential</Badge>}</p>
                            <p className="truncate text-[11px] text-ink-500">{d.category} · {d.fileName} · {d.sizeKb} KB</p>
                          </div>
                        </div>
                      </td>
                      {canSeeAll && (
                        <td><div className="flex items-center gap-2"><Avatar employee={emp} size="xs" /><div><p className="text-xs font-semibold text-ink-800">{emp ? fullName(emp) : d.employeeId}</p><p className="text-[10px] text-ink-500">{d.employeeId}</p></div></div></td>
                      )}
                      <td><button onClick={() => setHistoryDoc(d)} className="inline-flex items-center gap-1 rounded-lg border border-ink-200 px-2 py-1 text-[11px] font-bold text-ink-600 hover:bg-ink-50"><History className="h-3 w-3" /> v{d.version}</button></td>
                      <td><p className="text-xs text-ink-700">{fmtDate(d.uploadedAt)}</p><p className="text-[11px] text-ink-500">by {d.uploadedBy}</p></td>
                      <td>{d.expiryDate ? <Badge tone={isExpired ? 'danger' : expiringSoon ? 'warning' : 'neutral'}>{isExpired ? 'Expired' : 'Expires'} {fmtDate(d.expiryDate)}</Badge> : <span className="text-xs text-ink-400">No expiry</span>}</td>
                      <td>{d.signed ? <div><Badge tone="success"><FileCheck2 className="h-3 w-3" /> Signed</Badge><p className="mt-1 text-[10px] text-ink-500">{d.signatureName} · {fmtDate(d.signedAt)}</p></div> : <Badge tone="warning">Pending</Badge>}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon-sm" title="Download PDF summary" onClick={() => downloadDoc(d)}><Download className="h-4 w-4" /></Button>
                          {canSignDoc(d) && !d.signed && <Button variant="secondary" size="xs" icon={PenLine} onClick={() => { setSignDoc(d); setSignature(emp ? fullName(emp) : ''); }}>Sign</Button>}
                          {canUploadFor(d.employeeId) && <Button variant="secondary" size="xs" icon={Upload} onClick={() => triggerNewVersion(d)}>New version</Button>}
                          {isHr && <Button variant="ghost" size="icon-sm" title="Delete document" onClick={() => setDeleteDoc(d)}><Trash2 className="h-4 w-4 text-rose-500" /></Button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 bg-ink-50/40 px-4 py-2.5 text-[11px] text-ink-500">
          <span>Showing {visibleDocs.length} document{visibleDocs.length === 1 ? '' : 's'}{employeeFilter !== 'all' ? ` for ${employees.find((e) => e.id === employeeFilter)?.firstName || employeeFilter}` : ''}</span>
          <span>Medical documents are confidential and hidden from managers and other employees.</span>
        </div>
      </Card>

      {/* Upload modal */}
      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload document" description="If a document with the same name and employee exists, this upload becomes a new version and needs a fresh e-signature." size="lg"
        footer={<><Button variant="secondary" onClick={() => setUploadOpen(false)}>Cancel</Button><Button icon={Upload} onClick={submitUpload}>Upload document</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Employee" required className="sm:col-span-2">
            <Select value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
              <option value="">Select employee</option>
              {(canSeeAll ? scopeEmployees : scopeEmployees.filter((e) => e.id === me?.id)).map((e) => <option key={e.id} value={e.id}>{fullName(e)} — {e.id}</option>)}
            </Select>
          </Field>
          <Field label="Document name" required hint="e.g. Passport, Appointment Letter, AWS Certification"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Document name" /></Field>
          <Field label="Category" required><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as DocumentFile['category'], confidential: e.target.value === 'Medical' ? true : form.confidential })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Expiry date (optional)" hint="Leave blank for documents without an expiry."><Input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} /></Field>
          <Field label="Select file" required>
            <label className="flex h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-dashed border-ink-300 px-3 text-xs font-semibold text-ink-600 hover:border-brand-400 hover:bg-brand-50/40">
              <Upload className="h-4 w-4 text-brand-600" /> <span className="truncate">{form.fileName || 'Choose a PDF or image'}</span>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setForm({ ...form, fileName: f.name, sizeKb: Math.max(1, Math.round(f.size / 1024)) }); }} />
            </label>
          </Field>
          <div className="sm:col-span-2"><Toggle checked={form.confidential} onChange={(v) => setForm({ ...form, confidential: v })} label="Mark as confidential" description="Restricts access to the employee, HR Admin, Payroll Officer, Super Admin and Auditor." /></div>
        </div>
      </Modal>

      {/* Sign modal */}
      <Modal open={!!signDoc} onClose={() => { setSignDoc(null); setSignature(''); }} title="Apply e-signature" description={signDoc ? `${signDoc.name} · v${signDoc.version} · ${signDoc.fileName}` : ''} size="md"
        footer={<><Button variant="secondary" onClick={() => { setSignDoc(null); setSignature(''); }}>Cancel</Button><Button icon={PenLine} onClick={confirmSign}>Sign document</Button></>}>
        <InfoBanner tone="brand" title="Electronic signature">By typing your name below you agree that this constitutes your legal electronic signature for this document. The signature, name, timestamp and IP are recorded in the audit log.</InfoBanner>
        <Field label="Type your full name" required className="mt-4"><Input value={signature} onChange={(e) => setSignature(e.target.value)} placeholder="e.g. Sneha Nair" /></Field>
        <div className="mt-4 rounded-xl border border-ink-200 bg-ink-50/50 p-4 font-serif text-2xl italic text-ink-800">{signature || 'Your signature'}</div>
      </Modal>

      {/* Version history */}
      <Modal open={!!historyDoc} onClose={() => setHistoryDoc(null)} title="Version history" description={historyDoc ? `${historyDoc.name} · ${historyDoc.version} version${historyDoc.version === 1 ? '' : 's'}` : ''} size="md"
        footer={<Button onClick={() => setHistoryDoc(null)}>Close</Button>}>
        {historyDoc && (
          <ol className="relative ml-2 space-y-4 border-l border-ink-200 pl-5">
            {[...historyDoc.versions].reverse().map((v) => (
              <li key={v.version}>
                <span className={cn('absolute -left-[5px] mt-1 h-2.5 w-2.5 rounded-full', v.version === historyDoc.version ? 'bg-brand-600' : 'bg-ink-300')} />
                <p className="text-xs font-bold text-ink-800">Version {v.version} {v.version === historyDoc.version && <Badge tone="brand" className="ml-1">Current</Badge>}</p>
                <p className="mt-0.5 text-[11px] text-ink-500">{v.fileName} · uploaded {fmtDate(v.uploadedAt)} by {v.uploadedBy}</p>
              </li>
            ))}
          </ol>
        )}
      </Modal>

      {/* Delete confirm */}
      <Modal open={!!deleteDoc} onClose={() => setDeleteDoc(null)} title="Delete document?" description="This permanently removes the document and all its versions from the demo workspace. The action is audit-logged." size="sm"
        footer={<><Button variant="secondary" onClick={() => setDeleteDoc(null)}>Cancel</Button><Button variant="danger" icon={Trash2} onClick={() => { if (deleteDoc) { deleteDocument(deleteDoc.id); toast(`${deleteDoc.name} deleted.`, 'info'); } setDeleteDoc(null); }}>Delete permanently</Button></>}>
        {deleteDoc && <p className="text-sm leading-relaxed text-ink-600"><b>{deleteDoc.name}</b> for {(() => { const e = employees.find((x) => x.id === deleteDoc.employeeId); return e ? fullName(e) : deleteDoc.employeeId; })()}.</p>}
      </Modal>
    </div>
  );
}
