import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import writeXlsxFile from "write-excel-file/node";

export type ExportColumn = { key: string; label: string; numeric?: boolean };
export type ExportTable = { title: string; subtitle?: string; columns: ExportColumn[]; rows: Record<string, unknown>[] };
export type Format = "xlsx" | "csv" | "pdf";

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v));

/** Stops a spreadsheet from running typed text as a formula. */
export const safeCell = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export function toCsv({ columns, rows }: ExportTable): string {
  const quote = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
  const lines = [
    columns.map((c) => quote(c.label)),
    ...rows.map((r) => columns.map((c) => (c.numeric ? text(r[c.key]) : quote(safeCell(text(r[c.key])))))),
  ];
  return "\uFEFF" + lines.map((l) => l.join(",")).join("\r\n"); // the mark makes Excel read accents correctly
}

export async function toXlsx({ columns, rows }: ExportTable): Promise<Buffer> {
  const header = columns.map((c) => ({ value: c.label, fontWeight: "bold" as const }));
  const body = rows.map((r) =>
    columns.map((c) => {
      const v = r[c.key];
      if (v === null || v === undefined || v === "") return null;
      return c.numeric ? { value: Number(v), type: Number } : { value: text(v), type: String };
    }),
  );
  return writeXlsxFile([header, ...body], {
    columns: columns.map((c) => ({ width: Math.min(40, Math.max(12, c.label.length + 2, ...rows.slice(0, 200).map((r) => text(r[c.key]).length + 2))) })),
    stickyRowsCount: 1,
  }).toBuffer();
}

const INK = rgb(0.06, 0.09, 0.16);
const MUTED = rgb(0.36, 0.42, 0.51);
const LINE = rgb(0.89, 0.91, 0.94);

/** The built-in PDF fonts cover Western European letters only. */
function printable(font: PDFFont, value: string): string {
  return [...value.replace(/[\r\n\t]+/g, " ")].map((ch) => {
    try { font.encodeText(ch); return ch; } catch { /* try without the accent */ }
    const plain = ch.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    try { font.encodeText(plain); return plain; } catch { return "?"; }
  }).join("");
}

function wrap(font: PDFFont, value: string, size: number, width: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of printable(font, value).split(" ")) {
    while (font.widthOfTextAtSize(word, size) > width) {
      let n = word.length;
      while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
      if (line) { lines.push(line); line = ""; }
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width) { lines.push(line); line = word; } else line = next;
  }
  if (line || !lines.length) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1]!.slice(0, -3)}...`;
  return kept;
}

export async function toPdf(table: ExportTable & { totals?: string[]; company?: string; weights?: Record<string, number>; footer?: string[] }): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(table.title);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const [W, H, M] = [792, 612, 40]; // US Letter, landscape
  const size = 8.5;
  const weight = (c: ExportColumn) => table.weights?.[c.key] ?? (c.numeric ? 0.7 : 1.3);
  const sum = table.columns.reduce((s, c) => s + weight(c), 0);
  const widths = table.columns.map((c) => ((W - 2 * M) * weight(c)) / sum);
  let page!: PDFPage;
  let y = 0;

  const row = (cells: string[], font: PDFFont, color = INK) => {
    const lines = cells.map((c, i) => wrap(font, c, size, widths[i]! - 8, 4));
    const height = Math.max(...lines.map((l) => l.length)) * 11 + 7;
    if (y - height < M + 14) newPage();
    let x = M;
    lines.forEach((cell, i) => {
      cell.forEach((t, n) => {
        const right = table.columns[i]!.numeric ? widths[i]! - 8 - font.widthOfTextAtSize(t, size) : 0;
        page.drawText(t, { x: x + 4 + right, y: y - 12 - n * 11, size, font, color });
      });
      x += widths[i]!;
    });
    y -= height;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: LINE });
  };
  const newPage = () => {
    page = pdf.addPage([W, H]);
    y = H - M;
    if (pdf.getPageCount() === 1) {
      if (table.company) page.drawText(printable(regular, table.company), { x: M, y: y - 8, size: 9, font: regular, color: MUTED });
      page.drawText(printable(bold, table.title), { x: M, y: y - 28, size: 16, font: bold, color: INK });
      y -= 44;
      if (table.subtitle) { page.drawText(printable(regular, table.subtitle), { x: M, y, size: 9.5, font: regular, color: MUTED }); y -= 14; }
    }
    row(table.columns.map((c) => c.label), bold, MUTED);
  };

  newPage();
  table.rows.forEach((r) => row(table.columns.map((c) => text(r[c.key])), regular));
  if (!table.rows.length) { page.drawText("No records for this selection.", { x: M + 4, y: y - 16, size: 9.5, font: regular, color: MUTED }); y -= 24; }
  if (table.totals) row(table.totals, bold);
  for (const line of table.footer ?? []) {
    if (y < M + 34) newPage();
    y -= 15;
    page.drawText(wrap(regular, line, 9, W - 2 * M, 1)[0]!, { x: M, y, size: 9, font: regular, color: INK });
  }
  const pages = pdf.getPages();
  pages.forEach((p, i) => p.drawText(`Page ${i + 1} of ${pages.length}`, { x: M, y: 24, size: 8, font: regular, color: MUTED }));
  return pdf.save();
}

const TYPES: Record<Format, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv; charset=utf-8",
  pdf: "application/pdf",
};

export function fileResponse(body: string | Uint8Array, format: Format, name: string): Response {
  return new Response(typeof body === "string" ? body : new Uint8Array(body), {
    headers: {
      "Content-Type": TYPES[format],
      "Content-Disposition": `attachment; filename="${name.replace(/[^\w.-]+/g, "-")}.${format}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function exportResponse(table: Parameters<typeof toPdf>[0], format: Format, name: string): Promise<Response> {
  if (format === "csv") return fileResponse(toCsv(table), format, name);
  if (format === "xlsx") return fileResponse(await toXlsx(table), format, name);
  return fileResponse(await toPdf(table), format, name);
}

export const asFormat = (value: string | null): Format => (value === "csv" || value === "pdf" ? value : "xlsx");
