"use client";

import { useState } from "react";
import { BRAND } from "@/lib/brand";

export default function LeadsDownload() {
  const [pin, setPin] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");

  async function download(e: React.FormEvent) {
    e.preventDefault();
    setState("busy");
    setError("");
    try {
      const r = await fetch("/api/leads/download", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Download failed.");
      const name = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") || "")?.[1] || "Edusoft Leads.xlsx";
      const url = URL.createObjectURL(await r.blob());
      const a = Object.assign(document.createElement("a"), { href: url, download: name });
      a.click();
      URL.revokeObjectURL(url);
      setState("done");
      setPin("");
    } catch (err) {
      setError((err as Error).message);
      setState("idle");
    }
  }

  return (
    <main className="grid min-h-[100dvh] place-items-center bg-neutral-50 p-6">
      <form onSubmit={download} className="glass w-full max-w-[340px] rounded-[24px] p-7 text-center">
        <img src={BRAND.logo} alt={BRAND.company} className="mx-auto h-9" />
        <h1 className="mt-5 text-[19px] font-semibold tracking-tight">Download leads</h1>
        <p className="mt-1 text-[14px] text-neutral-500">Enter the team PIN to get the Excel file.</p>
        <input
          value={pin}
          onChange={(e) => { setPin(e.target.value.replace(/\D/g, "").slice(0, 8)); setError(""); setState("idle"); }}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          aria-label="PIN"
          placeholder="••••"
          className="mt-5 w-full rounded-2xl border border-black/10 bg-white px-4 py-3 text-center text-[22px] tracking-[0.5em] outline-none focus:border-[#029640] focus:ring-2 focus:ring-[#029640]/20"
        />
        {error && <p role="alert" className="mt-3 text-[13.5px] text-red-600">{error}</p>}
        {state === "done" && <p className="mt-3 text-[13.5px] text-[#029640]">Downloaded. Check your downloads folder.</p>}
        <button
          disabled={pin.length < 4 || state === "busy"}
          className="mt-5 w-full rounded-2xl px-4 py-3 text-[15px] font-semibold text-white transition disabled:opacity-40"
          style={{ background: BRAND.accent }}
        >
          {state === "busy" ? "Preparing…" : "Download Excel"}
        </button>
      </form>
    </main>
  );
}
