import { jsPDF } from 'jspdf';
import { autoTable, type RowInput } from 'jspdf-autotable';
import type { Report } from '../api/types';
import { formatDateFromIsoWib, formatRupiah, formatSigned } from './format';

type RGB = [number, number, number];

const C = {
  primary: [16, 43, 39] as RGB,
  secondary: [36, 72, 61] as RGB,
  ink: [23, 35, 31] as RGB,
  muted: [83, 98, 90] as RGB,
  faint: [120, 133, 125] as RGB,
  border: [229, 232, 227] as RGB,
  soft: [250, 248, 243] as RGB,
  white: [255, 255, 255] as RGB,
  whiteMuted: [204, 216, 210] as RGB,
  greenBg: [190, 255, 220] as RGB,
  greenText: [0, 33, 20] as RGB,
  redText: [92, 24, 19] as RGB,
  highlight: [226, 240, 233] as RGB,
};

const FONT = 'helvetica';

/** jsPDF standard fonts use WinAnsi; normalize punctuation that falls outside it. */
function pdfText(value: string): string {
  return value
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/\u2022/g, '-');
}

function lastAutoTableY(doc: jsPDF, fallback: number): number {
  const y = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  return typeof y === 'number' && Number.isFinite(y) ? y : fallback;
}

function roundedBox(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: RGB,
  stroke: RGB,
): void {
  doc.setFillColor(...fill);
  doc.setDrawColor(...stroke);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, w, h, r, r, 'FD');
}

/** Shrinks the font until `text` fits `maxWidth` (never below `minSize`). */
function fitText(
  doc: jsPDF,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  style: 'normal' | 'bold' = 'bold',
): void {
  let size = startSize;
  doc.setFont(FONT, style);
  doc.setFontSize(size);
  while (doc.getTextWidth(text) > maxWidth && size > minSize) {
    size = Math.max(minSize, size - 0.5);
    doc.setFontSize(size);
  }
}

const TABLE_MARGIN_BOTTOM = 22;

export function buildReportPdf(r: Report): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const M = 14;
  const contentW = pageW - M * 2;

  doc.setProperties({
    title: `${pdfText(r.sheetTitle)} - ${r.documentNumber}`,
    subject: `Laporan Keuangan ${r.mosqueName}`,
    author: `AMANIRA - ${r.mosqueName}`,
    creator: 'AMANIRA',
  });

  // ------------------------------------------------------------ header
  const leftMaxW = contentW - 52;
  doc.setFont(FONT, 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...C.secondary);
  doc.text('DOKUMEN PUBLIKASI RESMI', M, 18);

  doc.setFontSize(16.5);
  doc.setTextColor(...C.ink);
  const titleLines: string[] = doc.splitTextToSize(pdfText(r.sheetTitle), leftMaxW);
  let y = 25.2;
  doc.text(titleLines, M, y);
  y += (titleLines.length - 1) * 6.4;

  doc.setFont(FONT, 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(...C.muted);
  const periodLines: string[] = doc.splitTextToSize(pdfText(r.periodLine), leftMaxW);
  y += 5.2;
  doc.text(periodLines, M, y);
  const leftBottom = y + (periodLines.length - 1) * 3.9;

  // Status pill (top right)
  const statusLabelY = 18;
  doc.setFont(FONT, 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...C.muted);
  doc.text('Status Publikasi', pageW - M, statusLabelY, { align: 'right' });

  const pillText = 'Disetujui Pengurus';
  doc.setFont(FONT, 'bold');
  doc.setFontSize(8);
  const pillW = doc.getTextWidth(pillText) + 8;
  const pillH = 5.8;
  const pillY = statusLabelY + 2.2;
  const pillX = pageW - M - pillW;
  doc.setFillColor(...C.greenBg);
  doc.roundedRect(pillX, pillY, pillW, pillH, pillH / 2, pillH / 2, 'F');
  doc.setTextColor(...C.greenText);
  doc.text(pillText, pillX + pillW / 2, pillY + 3.9, { align: 'center' });

  const headerLineY = Math.max(leftBottom, pillY + pillH) + 5.2;
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.3);
  doc.line(M, headerLineY, pageW - M, headerLineY);

  // ------------------------------------------------------------ summary cards
  const cardY = headerLineY + 6;
  const cardGap = 3;
  const cardW = (contentW - cardGap * 3) / 4;
  const cardH = 21;
  const cards: Array<{ label: string; value: string; dark: boolean; valueColor: RGB }> = [
    { label: 'Saldo Awal', value: formatRupiah(r.openingBalance), dark: false, valueColor: C.ink },
    { label: 'Total Pemasukan', value: formatSigned(r.totalIncome), dark: false, valueColor: C.greenText },
    { label: 'Total Pengeluaran', value: formatSigned(-r.totalExpense), dark: false, valueColor: C.redText },
    { label: 'Saldo Akhir', value: formatRupiah(r.closingBalance), dark: true, valueColor: C.white },
  ];
  cards.forEach((card, i) => {
    const x = M + i * (cardW + cardGap);
    roundedBox(doc, x, cardY, cardW, cardH, 2.5, card.dark ? C.primary : C.soft, card.dark ? C.primary : C.border);
    doc.setFont(FONT, 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...(card.dark ? C.whiteMuted : C.muted));
    doc.text(card.label, x + 3.5, cardY + 6.3);
    doc.setTextColor(...card.valueColor);
    fitText(doc, card.value, cardW - 7, 12, 7.5, 'bold');
    doc.text(card.value, x + 3.5, cardY + 15.4);
  });

  // ------------------------------------------------------------ category tables
  let cursorY = cardY + cardH + 8;
  const colGap = 5;
  const colW = (contentW - colGap) / 2;
  const rightX = M + colW + colGap;

  doc.setFont(FONT, 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...C.ink);
  doc.text('Pemasukan per Kategori', M, cursorY);
  doc.text('Pengeluaran per Kategori', rightX, cursorY);
  const tableStart = cursorY + 2.6;

  const tableBase = {
    startY: tableStart,
    theme: 'grid' as const,
    tableLineColor: '#E5E8E3',
    tableLineWidth: 0.15,
    styles: {
      font: FONT,
      fontStyle: 'normal' as const,
      fontSize: 8,
      cellPadding: { top: 2, bottom: 2, left: 2.2, right: 2.2 },
      textColor: '#17231F',
      lineColor: '#E5E8E3',
      lineWidth: 0.15,
      overflow: 'linebreak' as const,
      valign: 'middle' as const,
    },
    headStyles: {
      fillColor: '#FAF8F3',
      textColor: '#53625A',
      fontStyle: 'bold' as const,
      fontSize: 7.3,
    },
    footStyles: {
      fillColor: '#FAF8F3',
      textColor: '#17231F',
      fontStyle: 'bold' as const,
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 'auto' as const },
      1: { cellWidth: 31, halign: 'right' as const },
      2: { cellWidth: 14, halign: 'right' as const },
    },
    showHead: 'everyPage' as const,
  };

  const emptyRow: RowInput[] = [
    [{ content: 'Belum ada data pada periode ini.', colSpan: 3, styles: { fontStyle: 'italic', textColor: '#53625A' } }],
  ];
  const incomeBody: RowInput[] =
    r.incomeByCategory.length > 0
      ? r.incomeByCategory.map((c) => [pdfText(c.name), formatRupiah(c.amount), `${c.percent}%`])
      : emptyRow;
  autoTable(doc, {
    ...tableBase,
    head: [['Kategori', 'Jumlah', 'Porsi']],
    body: incomeBody,
    foot: [['Total', formatRupiah(r.totalIncome), '']],
    margin: { left: M, right: pageW - M - colW, top: 16, bottom: TABLE_MARGIN_BOTTOM },
  });
  const leftFinalY = lastAutoTableY(doc, tableStart);

  const expenseBody: RowInput[] =
    r.expenseByCategory.length > 0
      ? r.expenseByCategory.map((c) => [pdfText(c.name), formatRupiah(c.amount), `${c.percent}%`])
      : emptyRow;
  autoTable(doc, {
    ...tableBase,
    head: [['Kategori', 'Jumlah', 'Porsi']],
    body: expenseBody,
    foot: [['Total', formatRupiah(r.totalExpense), '']],
    margin: { left: rightX, right: M, top: 16, bottom: TABLE_MARGIN_BOTTOM },
  });
  const rightFinalY = lastAutoTableY(doc, tableStart);
  cursorY = Math.max(leftFinalY, rightFinalY);

  // ------------------------------------------------------------ cashflow
  if (cursorY > pageH - 70) {
    doc.addPage();
    cursorY = 18;
  }
  cursorY += 8;
  doc.setFont(FONT, 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...C.ink);
  doc.text(pdfText(r.cashflowTitle), M, cursorY);

  const cashStart = cursorY + 2.6;
  const cashRows = r.cashflow.map((p) => ({
    periodKey: p.periodKey,
    cells: [
      pdfText(p.label),
      formatRupiah(p.openingBalance),
      formatSigned(p.income),
      formatSigned(-p.expense),
      formatRupiah(p.closingBalance),
    ],
  }));
  autoTable(doc, {
    startY: cashStart,
    head: [['Bulan', 'Saldo Awal', 'Pemasukan', 'Pengeluaran', 'Saldo Akhir']],
    body: cashRows.map((row) => row.cells),
    theme: 'grid',
    tableLineColor: '#E5E8E3',
    tableLineWidth: 0.15,
    styles: {
      font: FONT,
      fontStyle: 'normal',
      fontSize: 8,
      cellPadding: { top: 2, bottom: 2, left: 2.4, right: 2.4 },
      textColor: '#17231F',
      lineColor: '#E5E8E3',
      lineWidth: 0.15,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: '#FAF8F3',
      textColor: '#53625A',
      fontStyle: 'bold',
      fontSize: 7.3,
    },
    columnStyles: {
      0: { cellWidth: 46 },
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section !== 'body') return;
      const row = cashRows[data.row.index];
      if (row && row.periodKey === r.periodKey) data.cell.styles.fillColor = C.highlight;
      if (data.column.index === 2) data.cell.styles.textColor = C.greenText;
      if (data.column.index === 3) data.cell.styles.textColor = C.redText;
    },
    margin: { left: M, right: M, top: 16, bottom: TABLE_MARGIN_BOTTOM },
  });
  cursorY = lastAutoTableY(doc, cashStart);

  // ------------------------------------------------------------ approval footer
  cursorY += 10;
  if (cursorY > pageH - 42) {
    doc.addPage();
    cursorY = 20;
  }
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.3);
  doc.line(M, cursorY, pageW - M, cursorY);
  cursorY += 5.2;

  doc.setFont(FONT, 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...C.muted);
  const footerLine =
    `Disusun oleh Pengurus Keuangan ${r.mosqueName} melalui platform AMANIRA. ` +
    `Disetujui oleh ${r.approvedByName} (${r.approvedByRole}).`;
  const footerLines: string[] = doc.splitTextToSize(pdfText(footerLine), contentW - 66);
  doc.text(footerLines, M, cursorY);

  doc.setFont(FONT, 'bold');
  doc.setTextColor(...C.ink);
  doc.text(pdfText(`Nomor Dokumen: ${r.documentNumber}`), pageW - M, cursorY, { align: 'right' });
  doc.setFont(FONT, 'normal');
  doc.setTextColor(...C.muted);
  doc.text(pdfText(`Tanggal Publikasi: ${formatDateFromIsoWib(r.publishedAt)}`), pageW - M, cursorY + 4.3, {
    align: 'right',
  });

  // ------------------------------------------------------------ page numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const lineY = pageH - 11.5;
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.2);
    doc.line(M, lineY, pageW - M, lineY);
    doc.setFont(FONT, 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...C.faint);
    doc.text('AMANIRA - Portal Transparansi Keuangan Masjid', M, pageH - 7.4);
    doc.text(`Halaman ${i} dari ${totalPages}`, pageW - M, pageH - 7.4, { align: 'right' });
  }

  return doc;
}

export function reportPdfFilename(r: Report): string {
  const safe = r.documentNumber.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return `${safe || 'laporan-keuangan'}.pdf`;
}

export function downloadReportPdf(r: Report): void {
  buildReportPdf(r).save(reportPdfFilename(r));
}
