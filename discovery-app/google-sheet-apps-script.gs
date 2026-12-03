/**
 * Edusoft Client Discovery -> Google Sheet
 *
 * 1. Create a Google Sheet. Extensions > Apps Script. Paste this file and save.
 * 2. Deploy > New deployment > type "Web app". Execute as: Me. Who has access: Anyone.
 * 3. Copy the Web app URL into discovery-app/.env.local as
 *      GOOGLE_SHEET_WEBHOOK=https://script.google.com/macros/s/....../exec
 *    then restart `npm run dev`. Every "Send my details" adds a row to the "Leads" tab.
 */
const HEADERS = [
  ["submittedAt", "Submitted"], ["firm", "Business name"], ["contact", "Contact name"], ["phone", "Phone"],
  ["type", "Business type"], ["city", "City"], ["location", "Area"], ["address", "Shop address"], ["gps", "Exact location (lat, lng)"], ["model", "Setup"], ["software", "Recommended product"],
  ["sameType", "Same-type Edusoft users"], ["cityAll", "Edusoft users in city"], ["cityType", "Same-type users in city"], ["nearby", "Edusoft users nearby"], ["existingClient", "Already a client?"],
  ["status", "Follow-up status"],
];

function doPost(e) {
  const lead = JSON.parse(e.postData.contents);
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = book.getSheetByName("Leads") || book.insertSheet("Leads");
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS.map((h) => h[1]));
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold").setBackground("#029640").setFontColor("#ffffff");
    sheet.setFrozenRows(1);
  }
  // phone as text so Sheets keeps the leading 0
  sheet.appendRow(HEADERS.map((h) => (h[0] === "phone" ? "'" : "") + (lead[h[0]] ?? "")));
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}
