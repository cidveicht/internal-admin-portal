import PDFDocument from 'pdfkit';
import { Response } from 'express';

export interface PdfColumn<T> {
  key: keyof T;
  header: string;
  width: number; // points
  align?: 'left' | 'right';
  format?: (value: unknown, row: T) => string;
}

interface PdfOptions<T> {
  title: string;
  subtitle?: string;
  rows: T[];
  columns: PdfColumn<T>[];
  filename: string;
}

/**
 * Streams a basic table PDF to the response. Plain on purpose: the analyst
 * team forwards these to clients who care about content not chrome. Add
 * branding here if/when a report ever needs it.
 */
export function streamTablePdf<T extends object>(
  res: Response,
  opts: PdfOptions<T>,
): void {
  const doc = new PDFDocument({ size: 'A4', margin: 36, layout: 'landscape' });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${opts.filename}"`);
  doc.pipe(res);

  doc.font('Helvetica-Bold').fontSize(16).text(opts.title);
  if (opts.subtitle) {
    doc.moveDown(0.2);
    doc.font('Helvetica').fontSize(9).fillColor('#555').text(opts.subtitle);
    doc.fillColor('#000');
  }
  doc.moveDown(0.6);

  const startX = doc.x;
  let y = doc.y;
  const rowHeight = 18;

  // Header row
  doc.font('Helvetica-Bold').fontSize(9);
  let x = startX;
  for (const col of opts.columns) {
    doc.text(col.header, x + 2, y + 4, {
      width: col.width - 4,
      align: col.align ?? 'left',
    });
    x += col.width;
  }
  doc.moveTo(startX, y + rowHeight - 2)
    .lineTo(startX + opts.columns.reduce((sum, c) => sum + c.width, 0), y + rowHeight - 2)
    .strokeColor('#888').lineWidth(0.5).stroke();
  y += rowHeight;

  // Body
  doc.font('Helvetica').fontSize(9);
  for (const row of opts.rows) {
    if (y > doc.page.height - 60) {
      doc.addPage();
      y = doc.y;
    }
    x = startX;
    for (const col of opts.columns) {
      const raw = row[col.key];
      const text = col.format ? col.format(raw, row) : (raw == null ? '' : String(raw));
      doc.text(text, x + 2, y + 4, {
        width: col.width - 4,
        align: col.align ?? 'left',
        ellipsis: true,
        height: rowHeight - 6,
      });
      x += col.width;
    }
    y += rowHeight;
  }

  doc.end();
}
