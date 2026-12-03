import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";

// Leads land next to the client workbooks, outside the app folder.
export const DIR = process.env.LEADS_DIR || path.join(process.cwd(), "..");
export const LOG = path.join(DIR, "leads.jsonl"); // source of truth, one submission per line
export const XLSX = path.join(DIR, "Edusoft Leads.xlsx"); // new leads are appended; the team can add notes freely
export const SHEET_WEBHOOK = process.env.GOOGLE_SHEET_WEBHOOK || ""; // optional Google Apps Script web app URL

export const FIELDS = [
  ["submittedAt", "Submitted", 20],
  ["firm", "Business name", 30],
  ["contact", "Contact name", 20],
  ["phone", "Phone", 15],
  ["type", "Business type", 22],
  ["city", "City", 16],
  ["location", "Area", 22],
  ["address", "Shop address", 32],
  ["gps", "Exact location (lat, lng)", 22],
  ["model", "Setup", 14],
  ["software", "Recommended product", 30],
  ["sameType", "Same-type Edusoft users", 12],
  ["cityAll", "Edusoft users in city", 12],
  ["cityType", "Same-type users in city", 12],
  ["nearby", "Edusoft users nearby", 12],
  ["existingClient", "Already a client?", 28],
  ["status", "Follow-up status", 16],
] as const;

export type Lead = Record<(typeof FIELDS)[number][0], string | number>;

export const str = (v: unknown, max = 120) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);

let queue: Promise<unknown> = Promise.resolve();
/** Run file work one job at a time, so a download never reads a half-written workbook. */
export function serial<T>(fn: () => Promise<T>): Promise<T> {
  const job = queue.then(fn);
  queue = job.catch(() => undefined);
  return job;
}

/** Add any leads from the log that are not in the workbook yet. Existing rows (and the team's notes) are kept. */
export async function syncWorkbook() {
  const leads = (await readFile(LOG, "utf8")).split("\n").filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  const wb = new ExcelJS.Workbook();
  let ws: ExcelJS.Worksheet | undefined;
  try {
    await stat(XLSX);
    await wb.xlsx.readFile(XLSX);
    ws = wb.getWorksheet("Leads");
  } catch { /* first lead: create the file */ }
  if (!ws) {
    ws = wb.addWorksheet("Leads", { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = FIELDS.map(([key, header, width]) => ({ key, header, width }));
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF029640" } };
    head.alignment = { vertical: "middle", wrapText: true };
    head.height = 30;
    ws.autoFilter = { from: "A1", to: { row: 1, column: FIELDS.length } };
  }
  const have = Math.max(0, ws.actualRowCount - 1);
  if (have >= leads.length) return;
  for (const lead of leads.slice(have)) ws.addRow(FIELDS.map(([k]) => lead[k] ?? ""));
  await wb.xlsx.writeFile(XLSX);
}

