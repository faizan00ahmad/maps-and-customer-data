import { NextResponse } from "next/server";
import { readFile, stat } from "node:fs/promises";
import { timingSafeEqual } from "node:crypto";
import { LOG, XLSX, serial, syncWorkbook } from "@/lib/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The PIN lives in .env.local (LEADS_PIN), never in the code: this repository is public.
const PIN = process.env.LEADS_PIN || "";
const MAX_TRIES = 5;
const LOCK_MS = 10 * 60 * 1000;
const tries = new Map<string, { n: number; until: number }>(); // per client address

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function POST(req: Request) {
  if (!PIN) return NextResponse.json({ error: "Download is not set up. Add LEADS_PIN to .env.local." }, { status: 503 });
  const who = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const t = tries.get(who);
  if (t && t.until > Date.now()) return NextResponse.json({ error: "Too many wrong PINs. Try again in 10 minutes." }, { status: 429 });

  let pin = "";
  try { pin = String((await req.json()).pin ?? "").trim(); } catch { /* empty body */ }
  if (!same(pin, PIN)) {
    const n = (t && t.until <= Date.now() && t.n >= MAX_TRIES ? 0 : t?.n ?? 0) + 1;
    tries.set(who, { n, until: n >= MAX_TRIES ? Date.now() + LOCK_MS : 0 });
    return NextResponse.json({ error: n >= MAX_TRIES ? "Too many wrong PINs. Try again in 10 minutes." : "Wrong PIN." }, { status: 401 });
  }
  tries.delete(who);

  try {
    const file = await serial(async () => {
      try { await stat(LOG); await syncWorkbook(); } catch { /* no new leads, or the workbook is open in Excel */ }
      return readFile(XLSX);
    });
    const name = `Edusoft Leads ${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" })}.xlsx`;
    return new NextResponse(file, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "No leads yet." }, { status: 404 });
  }
}
