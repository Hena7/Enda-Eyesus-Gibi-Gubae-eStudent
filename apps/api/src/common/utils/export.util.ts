import type { ReportResponseDto } from '@estudent/contracts';
import ExcelJS from 'exceljs';

const FORMULA_TRIGGER_RE = /^[\s\uFEFF\xA0]*[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection triggers (=, +, -, @, tab, CR)
 * so Excel/LibreOffice treats every exported text cell strictly as data.
 */
export function neutralizeSpreadsheetValue(
  value: string | number | boolean | null | undefined,
): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (FORMULA_TRIGGER_RE.test(text)) {
    return `'${text}`;
  }
  return text;
}

export function formatCsvCell(value: string | number | boolean | null | undefined): string {
  const safe = neutralizeSpreadsheetValue(value);
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildCsvReportBuffer(
  report: ReportResponseDto,
  locale: 'en' | 'am' = 'en',
): Buffer {
  const headers = report.columns.map((c) => (locale === 'am' ? c.labelAm : c.labelEn));
  const lines: string[] = [headers.map((h) => formatCsvCell(h)).join(',')];

  for (const row of report.rows) {
    lines.push(report.columns.map((c) => formatCsvCell(row[c.key])).join(','));
  }

  // Include UTF-8 BOM so spreadsheet software decodes Ge'ez/Amharic characters cleanly
  return Buffer.from(`\uFEFF${lines.join('\r\n')}`, 'utf8');
}

export async function buildXlsxReportBuffer(
  report: ReportResponseDto,
  locale: 'en' | 'am' = 'en',
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Enda Eyesus Gibi Gubae eStudent';
  workbook.created = new Date();

  const sheetTitle =
    (locale === 'am' ? report.titleAm : report.titleEn).replace(/[\\/*?:[\]]/g, '').slice(0, 31) ||
    'Report';
  const sheet = workbook.addWorksheet(sheetTitle);

  sheet.columns = report.columns.map((c) => ({
    header: neutralizeSpreadsheetValue(locale === 'am' ? c.labelAm : c.labelEn),
    key: c.key,
    width: 24,
  }));

  sheet.getRow(1).font = { bold: true };

  for (const row of report.rows) {
    const safeRow: Record<string, string | number | boolean> = {};
    for (const col of report.columns) {
      const raw = row[col.key];
      if (typeof raw === 'number' || typeof raw === 'boolean') {
        safeRow[col.key] = raw;
      } else {
        safeRow[col.key] = neutralizeSpreadsheetValue(raw);
      }
    }
    sheet.addRow(safeRow);
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
