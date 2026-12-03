/**
 * Edusoft Client Discovery -> Google Sheet
 *
 * 1. Create a Google Sheet. Extensions > Apps Script. Paste this file.
 * 2. Change SECRET below to a long random text of your own, then save.
 * 3. Deploy > New deployment > type "Web app". Execute as: Me. Who has access: Anyone.
 *    (After any later edit: Deploy > Manage deployments > Edit > Version: New version.)
 * 4. In Vercel (Settings > Environment Variables) and/or discovery-app/.env.local set:
 *      GOOGLE_SHEET_WEBHOOK=<the Web app URL ending in /exec>
 *      GOOGLE_SHEET_SECRET=<the same SECRET as below>
 *    Every "Book a demo" adds a row to the "Leads" tab, and /leads (with the PIN) downloads it as Excel.
 */
const SECRET = "change-me-to-a-long-random-text";

const HEADERS = [
  ["submittedAt", "Submitted"], ["firm", "Business name"], ["contact", "Contact name"], ["phone", "Phone"],
  ["type", "Business type"], ["city", "City"], ["location", "Area"], ["address", "Shop address"], ["gps", "Exact location (lat, lng)"], ["model", "Setup"], ["software", "Recommended product"],
  ["sameType", "Same-type Edusoft users"], ["cityAll", "Edusoft users in city"], ["cityType", "Same-type users in city"], ["nearby", "Edusoft users nearby"], ["existingClient", "Already a client?"],
  ["status", "Follow-up status"],
];

const reply = (obj) => ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);

function leadsSheet() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = book.getSheetByName("Leads") || book.insertSheet("Leads");
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS.map((h) => h[1]));
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold").setBackground("#029640").setFontColor("#ffffff");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return reply({ ok: false, error: "bad json" }); }
  if (body.secret !== SECRET) return reply({ ok: false, error: "wrong secret" });
  const sheet = leadsSheet();

  if (body.action === "list") {
    // every row, header first; the team's own extra columns come along
    return reply({ ok: true, rows: sheet.getDataRange().getDisplayValues() });
  }

  const lead = body.lead || {};
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    // phone as text so Sheets keeps the leading 0
    sheet.appendRow(HEADERS.map((h) => (h[0] === "phone" ? "'" : "") + (lead[h[0]] ?? "")));
  } finally {
    lock.releaseLock();
  }
  return reply({ ok: true });
}
