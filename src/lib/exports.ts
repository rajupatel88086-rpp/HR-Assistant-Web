import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { AppSettings, Employee, PayrollRun, Payslip } from '../types';
import { fmtDate, fullName, inr } from './utils';

export type Cell = string | number;

export interface ExportTableOptions {
  filename: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: Cell[][];
  orientation?: 'portrait' | 'landscape';
  summary?: { label: string; value: string }[];
  company?: string;
}

function safeName(name: string) {
  return name.replace(/[^A-Za-z0-9._-]+/g, '_');
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportCSV(filename: string, headers: string[], rows: Cell[][], subtitle?: string) {
  const esc = (v: Cell) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [];
  if (subtitle) lines.push(esc(subtitle), '');
  lines.push(headers.map(esc).join(','));
  rows.forEach((r) => lines.push(r.map(esc).join(',')));
  downloadBlob(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }), safeName(filename.endsWith('.csv') ? filename : `${filename}.csv`));
}

export function exportXLSX(filename: string, sheets: { name: string; headers: string[]; rows: Cell[][] }[]) {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws = XLSX.utils.aoa_to_sheet([sheet.headers, ...sheet.rows]);
    const colWidths = sheet.headers.map((h, i) => ({ wch: Math.min(42, Math.max(12, h.length + 4, ...sheet.rows.slice(0, 80).map((r) => String(r[i] ?? '').length + 2))) }));
    ws['!cols'] = colWidths;
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }
  XLSX.writeFile(wb, safeName(filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`));
}

function pdfHeader(doc: jsPDF, title: string, subtitle: string | undefined, company: string) {
  const width = doc.internal.pageSize.getWidth();
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, width, 26, 'F');
  doc.setFillColor(99, 102, 241);
  doc.roundedRect(14, 7.5, 11, 11, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('N', 19.5, 15, { align: 'center' });
  doc.setFontSize(11);
  doc.text('NovaHR', 28, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(company, 28, 17.6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(title, width - 14, 12.5, { align: 'right' });
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    doc.text(subtitle, width - 14, 17.6, { align: 'right' });
  }
}

function pdfFooter(doc: jsPDF) {
  const pages = doc.getNumberOfPages();
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120, 130, 148);
    doc.text('Generated from NovaHR. Confidential — for internal use only.', 14, height - 8);
    doc.text(`Page ${i} of ${pages}`, width - 14, height - 8, { align: 'right' });
  }
}

export function exportTablePDF(opts: ExportTableOptions) {
  const doc = new jsPDF({ orientation: opts.orientation || 'landscape', unit: 'mm', format: 'a4' });
  const company = opts.company || 'NovaOrbit Technologies';
  pdfHeader(doc, opts.title, opts.subtitle, company);
  let startY = 32;
  if (opts.summary?.length) {
    const width = doc.internal.pageSize.getWidth();
    const boxW = Math.min(62, (width - 28 - 8) / opts.summary.length);
    opts.summary.forEach((s, i) => {
      const x = 14 + i * (boxW + 4);
      doc.setDrawColor(226, 232, 240);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(x, startY, boxW, 16, 2, 2, 'FD');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'normal');
      doc.text(s.label.toUpperCase(), x + 4, startY + 6);
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text(s.value, x + 4, startY + 12.5);
    });
    startY += 22;
  }
  autoTable(doc, {
    startY,
    head: [opts.headers],
    body: opts.rows.map((r) => r.map((c) => String(c ?? ''))),
    styles: { fontSize: 7.5, cellPadding: 2.4, textColor: [52, 61, 80], lineColor: [226, 232, 240], lineWidth: 0.15 },
    headStyles: { fillColor: [79, 70, 229], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.5 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14, bottom: 16 },
    didDrawPage: () => undefined,
  });
  pdfFooter(doc);
  doc.save(safeName(opts.filename.endsWith('.pdf') ? opts.filename : `${opts.filename}.pdf`));
}

export function payslipPDF(employee: Employee, run: PayrollRun, slip: Payslip, settings: AppSettings) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210;
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, W, 32, 'F');
  doc.setFillColor(99, 102, 241);
  doc.roundedRect(14, 9, 13, 13, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('N', 20.5, 17.5, { align: 'center' });
  doc.setFontSize(14);
  doc.text(settings.companyName, 31, 15.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(settings.companyAddress, 31, 21, { maxWidth: 115 });
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('PAYSLIP', W - 14, 14, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(run.periodLabel, W - 14, 20, { align: 'right' });
  doc.text(`Pay date: ${fmtDate(run.payDate)}`, W - 14, 25, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(fullName(employee), 14, 43);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(75, 85, 103);
  doc.text(`${employee.designation} · ${employee.id}`, 14, 48.5);

  autoTable(doc, {
    startY: 54,
    body: [
      ['Employee ID', employee.id, 'Department', employee.departmentId.replace('DEPT-', '')],
      ['Designation', employee.designation, 'Location', employee.locationId.replace('LOC-', '')],
      ['Bank', `${employee.bankName} ${employee.bankAccount ? '••••' + employee.bankAccount.slice(-4) : ''}`, 'PAN', employee.pan || '—'],
      ['Days payable', `${slip.daysPayable}`, 'Loss of pay days', `${slip.lopDays}`],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2, lineColor: [226, 232, 240], lineWidth: 0.15, textColor: [52, 61, 80] },
    columnStyles: { 0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 33 }, 1: { cellWidth: 58 }, 2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 33 }, 3: { cellWidth: 58 } },
    margin: { left: 14, right: 14 },
  });

  const earnings = slip.lines.filter((l) => l.type === 'earning');
  const deductions = slip.lines.filter((l) => l.type === 'deduction');
  const startY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Earnings', 14, startY);
  doc.text('Deductions', 110, startY);
  autoTable(doc, {
    startY: startY + 3,
    head: [['Component', 'Amount (₹)']],
    body: earnings.map((l) => [l.label, Number(l.amount).toLocaleString('en-IN')]),
    foot: [['Gross Earnings', slip.grossEarnings.toLocaleString('en-IN')]],
    styles: { fontSize: 8, cellPadding: 2.2, lineColor: [226, 232, 240], lineWidth: 0.15 },
    headStyles: { fillColor: [79, 70, 229], textColor: [255, 255, 255] },
    footStyles: { fillColor: [238, 242, 255], textColor: [49, 46, 129], fontStyle: 'bold' },
    margin: { left: 14, right: 108 },
    tableWidth: 86,
  });
  autoTable(doc, {
    startY: startY + 3,
    head: [['Component', 'Amount (₹)']],
    body: deductions.map((l) => [l.label, Number(l.amount).toLocaleString('en-IN')]),
    foot: [['Total Deductions', slip.totalDeductions.toLocaleString('en-IN')]],
    styles: { fontSize: 8, cellPadding: 2.2, lineColor: [226, 232, 240], lineWidth: 0.15 },
    headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255] },
    footStyles: { fillColor: [241, 245, 249], textColor: [30, 41, 59], fontStyle: 'bold' },
    margin: { left: 110, right: 14 },
    tableWidth: 86,
  });
  const endY = Math.max((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10, startY + 50);
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(14, endY, W - 28, 20, 3, 3, 'F');
  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text('NET PAY', 20, endY + 8);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(inr(slip.netPay), W - 20, endY + 12.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('This is a computer-generated payslip and does not require a signature. Figures are in INR.', 14, endY + 29);
  doc.text(`Employer PF contribution: ₹${(Math.min(1800, Math.round(employee.ctcAnnual / 12 * 0.4 * 0.12))).toLocaleString('en-IN')} · Gratuity provision included in CTC.`, 14, endY + 34);
  pdfFooter(doc);
  doc.save(`Payslip_${employee.id}_${run.month}.pdf`);
}

export function letterPDF(opts: {
  filename: string;
  title: string;
  refNo: string;
  date: string;
  recipientName: string;
  recipientLines?: string[];
  subject: string;
  paragraphs: string[];
  closing?: string;
  signatoryName: string;
  signatoryTitle: string;
  company: string;
  address?: string;
}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(30, 27, 75);
  doc.text(opts.company, 20, 26);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(opts.address || 'NovaOrbit Technologies, Bengaluru, India', 20, 32, { maxWidth: 120 });
  doc.setDrawColor(79, 70, 229);
  doc.setLineWidth(0.8);
  doc.line(20, 38, W - 20, 38);
  doc.setLineWidth(0.2);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(opts.title.toUpperCase(), W - 20, 52, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(75, 85, 103);
  doc.text(`Ref: ${opts.refNo}`, 20, 52);
  doc.text(`Date: ${fmtDate(opts.date)}`, 20, 57.5);
  let y = 70;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Dear ${opts.recipientName},`, 20, y);
  y += 8;
  (opts.recipientLines || []).forEach((line) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(75, 85, 103);
    doc.text(line, 20, y);
    y += 4.8;
  });
  if (opts.recipientLines?.length) y += 3;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`Subject: ${opts.subject}`, 20, y);
  y += 9;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(52, 61, 80);
  for (const para of opts.paragraphs) {
    const lines = doc.splitTextToSize(para, W - 40);
    for (const line of lines) {
      if (y > 262) {
        doc.addPage();
        y = 24;
      }
      doc.text(line, 20, y);
      y += 5.3;
    }
    y += 4;
  }
  if (y > 245) {
    doc.addPage();
    y = 30;
  }
  doc.setTextColor(52, 61, 80);
  doc.text(opts.closing || 'Warm regards,', 20, y + 4);
  y += 18;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(opts.signatoryName, 20, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(75, 85, 103);
  doc.text(opts.signatoryTitle, 20, y + 5);
  doc.text(opts.company, 20, y + 10);
  pdfFooter(doc);
  doc.save(safeName(opts.filename.endsWith('.pdf') ? opts.filename : `${opts.filename}.pdf`));
}

export function certificatePDF(opts: { filename: string; recipientName: string; courseTitle: string; providerName: string; date: string; certificateId: string; score?: number }) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, W, H, 'F');
  doc.setDrawColor(79, 70, 229);
  doc.setLineWidth(1.6);
  doc.rect(9, 9, W - 18, H - 18);
  doc.setDrawColor(199, 210, 254);
  doc.setLineWidth(0.4);
  doc.rect(13, 13, W - 26, H - 26);
  doc.setTextColor(79, 70, 229);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('NOVAORBIT ACADEMY', W / 2, 31, { align: 'center' });
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(28);
  doc.text('Certificate of Completion', W / 2, 50, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text('This certifies that', W / 2, 68, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  doc.setTextColor(30, 27, 75);
  doc.text(opts.recipientName, W / 2, 84, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text('has successfully completed', W / 2, 96, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(opts.courseTitle, W / 2, 108, { align: 'center', maxWidth: W - 80 });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Offered by ${opts.providerName}${opts.score ? ` · Score ${opts.score}%` : ''}`, W / 2, 117, { align: 'center' });
  doc.setDrawColor(203, 213, 225);
  doc.line(46, 139, 110, 139);
  doc.line(W - 110, 139, W - 46, 139);
  doc.setFontSize(8.5);
  doc.setTextColor(52, 61, 80);
  doc.text(fmtDate(opts.date), 78, 145, { align: 'center' });
  doc.text('Date of completion', 78, 150, { align: 'center' });
  doc.text('Priya Sharma', W - 78, 145, { align: 'center' });
  doc.text('People & Culture Lead', W - 78, 150, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Certificate ID: ${opts.certificateId}`, W / 2, 164, { align: 'center' });
  doc.save(safeName(opts.filename.endsWith('.pdf') ? opts.filename : `${opts.filename}.pdf`));
}

export function imagePDF(pngDataUrl: string, filename: string, title: string, imgW: number, imgH: number) {
  const landscape = imgW > imgH;
  const doc = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  pdfHeader(doc, title, 'Organisation chart', 'NovaOrbit Technologies');
  const maxW = pageW - 24;
  const maxH = pageH - 46;
  const ratio = Math.min(maxW / imgW, maxH / imgH);
  const w = imgW * ratio;
  const h = imgH * ratio;
  doc.addImage(pngDataUrl, 'PNG', (pageW - w) / 2, 34, w, h);
  pdfFooter(doc);
  doc.save(safeName(filename.endsWith('.pdf') ? filename : `${filename}.pdf`));
}

export function downloadText(filename: string, content: string) {
  downloadBlob(new Blob([content], { type: 'text/plain;charset=utf-8' }), filename);
}

export function sampleCSVHeaders() {
  return ['firstName', 'lastName', 'email', 'phone', 'gender', 'departmentId', 'designation', 'locationId', 'managerId', 'employmentType', 'workMode', 'joinDate', 'ctcAnnual', 'status'];
}
