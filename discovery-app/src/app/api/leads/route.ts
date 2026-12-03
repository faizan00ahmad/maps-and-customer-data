import { NextResponse } from "next/server";
import { appendFile } from "node:fs/promises";
import { checkPhone } from "@/lib/data";
import { LOG, SHEET_WEBHOOK, num, serial, str, syncWorkbook, type Lead } from "@/lib/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function toGoogleSheet(lead: Lead) {
  if (!SHEET_WEBHOOK) return "off";
  try {
    const r = await fetch(SHEET_WEBHOOK, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(lead), signal: AbortSignal.timeout(8000) });
    return r.ok ? "ok" : `http ${r.status}`;
  } catch (e) {
    return `failed: ${(e as Error).message}`;
  }
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  const firm = str(body.firm);
  const ph = checkPhone(str(body.phone, 24));
  const phone = ph.pretty;
  if (!firm || !ph.valid) return NextResponse.json({ error: "business name and a valid phone are required" }, { status: 400 });

  const lead: Lead = {
    submittedAt: new Date().toLocaleString("en-GB", { timeZone: "Asia/Karachi" }),
    firm,
    contact: str(body.contact, 80),
    phone,
    type: str(body.type, 40),
    city: str(body.city, 60),
    location: str(body.location, 80),
    address: str(body.address, 160),
    gps: /^-?\d{1,2}\.\d+, -?\d{1,3}\.\d+$/.test(str(body.gps, 40)) ? str(body.gps, 40) : "",
    model: str(body.model, 20),
    software: str(body.software, 80),
    sameType: num(body.sameType),
    cityAll: num(body.cityAll),
    cityType: num(body.cityType),
    nearby: num(body.nearby),
    existingClient: str(body.existingClient, 120),
    status: "New",
  };

  const job = serial(async () => {
    await appendFile(LOG, JSON.stringify(lead) + "\n", "utf8");
    let excel = "ok";
    try { await syncWorkbook(); } catch (e) {
      // usually the workbook is open in Excel; the log keeps the lead and the next submission catches up
      excel = `skipped: ${(e as NodeJS.ErrnoException).code || (e as Error).message}`;
    }
    return { excel, sheet: await toGoogleSheet(lead) };
  });

  try {
    const out = await job;
    console.log(`[leads] ${firm} · excel ${out.excel} · google sheet ${out.sheet}`);
    return NextResponse.json({ ok: true, ...out });
  } catch (e) {
    console.error("[leads] could not save", e);
    return NextResponse.json({ error: "could not save" }, { status: 500 });
  }
}
